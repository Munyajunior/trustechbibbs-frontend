import { act, fireEvent, render, screen } from "@testing-library/react";

import { EntranceCodeScreen } from "@/components/features/entrance-code-screen";
import { ENTRANCE_TOKEN_KEY, fetchEntranceCode, type EntranceCode } from "@/lib/api/attendance";
import { ApiError, ApiUnreachableError } from "@/lib/api/client";

jest.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, values: Record<string, string | number> = {}) => {
    const messages = jest.requireActual("@/messages/en.json");
    const text = String(`${namespace}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages));
    return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
  },
}));
jest.mock("@/lib/api/attendance", () => ({ ...jest.requireActual("@/lib/api/attendance"), fetchEntranceCode: jest.fn() }));
jest.mock("qrcode", () => ({ toDataURL: jest.fn() }));

const code = (overrides: Partial<EntranceCode> = {}): EntranceCode => ({
  code: "123456", expires_in: 20, window_seconds: 30, campus_name: "Douala Campus", server_time: "2026-11-23T08:00:00Z", ...overrides,
});
const unauthorized = new ApiError(401, { code: "DEVICE_UNAUTHORIZED", message_en: "Unknown device.", message_fr: "Appareil inconnu.", details: [], reference_id: "r" });
const flush = () => act(async () => { await Promise.resolve(); });
const qrMock = () => (jest.requireMock("qrcode") as { toDataURL: jest.Mock }).toDataURL;

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  window.localStorage.clear();
  qrMock().mockResolvedValue("data:image/png;base64,QR");
});
afterEach(() => { jest.useRealTimers(); });

describe("EntranceCodeScreen", () => {
  it("shows the campus, the code in two groups and a QR for the lecturer sign-in link", async () => {
    window.localStorage.setItem(ENTRANCE_TOKEN_KEY, "dev-token");
    jest.mocked(fetchEntranceCode).mockResolvedValue(code());
    render(<EntranceCodeScreen locale="en" />);
    expect(await screen.findByText("123 456")).toBeInTheDocument();
    expect(screen.getByText("Douala Campus")).toBeInTheDocument();
    expect(fetchEntranceCode).toHaveBeenCalledWith("dev-token", "en");
    const qr = await screen.findByRole("img", { name: /QR code/ });
    expect(qr).toHaveAttribute("src", "data:image/png;base64,QR");
    expect(qrMock().mock.calls[0][0]).toBe(`${window.location.origin}/en/lecturer?code=123456`);
  });

  it("asks for a pairing code when none is stored, and stores the one entered", async () => {
    jest.mocked(fetchEntranceCode).mockResolvedValue(code());
    render(<EntranceCodeScreen locale="en" />);
    fireEvent.change(await screen.findByLabelText("Pairing code"), { target: { value: " paired-token " } });
    fireEvent.click(screen.getByRole("button", { name: "Use this pairing code" }));
    expect(window.localStorage.getItem(ENTRANCE_TOKEN_KEY)).toBe("paired-token");
    expect(await screen.findByText("123 456")).toBeInTheDocument();
    expect(fetchEntranceCode).toHaveBeenCalledWith("paired-token", "en");
  });

  it("clears the stored token on 401 and says the screen was revoked", async () => {
    window.localStorage.setItem(ENTRANCE_TOKEN_KEY, "dev-token");
    jest.mocked(fetchEntranceCode).mockRejectedValue(unauthorized);
    render(<EntranceCodeScreen locale="en" />);
    expect(await screen.findByText(/This screen was revoked/)).toBeInTheDocument();
    expect(window.localStorage.getItem(ENTRANCE_TOKEN_KEY)).toBeNull();
    expect(screen.getByLabelText("Pairing code")).toBeInTheDocument();
  });

  it("never shows an expired code while offline; it shows Reconnecting instead", async () => {
    window.localStorage.setItem(ENTRANCE_TOKEN_KEY, "dev-token");
    jest.mocked(fetchEntranceCode).mockResolvedValueOnce(code({ expires_in: 5 })).mockRejectedValue(new ApiUnreachableError(new Error("down")));
    render(<EntranceCodeScreen locale="en" />);
    expect(await screen.findByText("123 456")).toBeInTheDocument();

    // Still inside the window: the code stays on screen.
    await act(async () => { jest.advanceTimersByTime(3000); });
    await flush();
    expect(screen.getByText("123 456")).toBeInTheDocument();

    // Window over and the refetch failed: no stale code.
    await act(async () => { jest.advanceTimersByTime(3000); });
    await flush();
    expect(fetchEntranceCode).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("123 456")).not.toBeInTheDocument();
    expect(screen.getByText("Reconnecting…")).toBeInTheDocument();
  });

  it("fetches again when the window ends and every 15 seconds", async () => {
    window.localStorage.setItem(ENTRANCE_TOKEN_KEY, "dev-token");
    jest.mocked(fetchEntranceCode).mockResolvedValueOnce(code({ expires_in: 4 })).mockResolvedValue(code({ code: "654321", expires_in: 30 }));
    render(<EntranceCodeScreen locale="en" />);
    expect(await screen.findByText("123 456")).toBeInTheDocument();
    expect(fetchEntranceCode).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(4500); });
    await flush();
    expect(fetchEntranceCode).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("654 321")).toBeInTheDocument();
    await act(async () => { jest.advanceTimersByTime(15000); });
    await flush();
    expect(fetchEntranceCode).toHaveBeenCalledTimes(3);
  });
});
