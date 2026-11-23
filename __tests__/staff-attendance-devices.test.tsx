import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { StaffAttendanceDevices } from "@/components/features/staff-attendance-devices";
import { listCampuses } from "@/lib/api/academic-schedule";
import { ENTRANCE_TOKEN_KEY, listDevices, pairDevice, revokeDevice, type EntranceDevice } from "@/lib/api/attendance";
import { ApiError } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

jest.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, values: Record<string, string | number> = {}) => {
    const messages = jest.requireActual("@/messages/en.json");
    const text = String(`${namespace}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages));
    return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
  },
}));
const push = jest.fn();
jest.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }));
jest.mock("@/lib/api/attendance", () => ({ ...jest.requireActual("@/lib/api/attendance"), listDevices: jest.fn(), pairDevice: jest.fn(), revokeDevice: jest.fn() }));
jest.mock("@/lib/api/academic-schedule", () => ({ listCampuses: jest.fn() }));

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const device = (overrides: Partial<EntranceDevice> = {}): EntranceDevice => ({
  id: "d1", campus_id: "c1", campus_name: "Douala", name: "Main gate", is_active: true, last_seen_at: minutesAgo(1), created_at: "2026-11-01T00:00:00Z", ...overrides,
});
const campus = { id: "c1", code: "DLA", name_en: "Douala", name_fr: "Douala", city: "Douala", is_active: true };
const failure = new ApiError(500, { code: "BOOM", message_en: "Server fault.", message_fr: "Erreur.", details: [], reference_id: "r" });

beforeEach(() => {
  jest.resetAllMocks();
  window.localStorage.clear();
  jest.mocked(listCampuses).mockResolvedValue([campus]);
  useAuthStore.setState({
    accessToken: "tok",
    user: { id: "me", email: "dm@example.org", full_name: "DM", roles: ["discipline_master"], must_change_password: false, preferred_locale: "en" },
  });
});

async function pairMainGate() {
  await userEvent.selectOptions(await screen.findByLabelText("Campus"), "c1");
  await userEvent.type(screen.getByLabelText("Screen name"), "Main gate");
  await userEvent.click(screen.getByRole("button", { name: "Pair screen" }));
}

describe("StaffAttendanceDevices", () => {
  it("lists devices with status and marks stale ones offline", async () => {
    jest.mocked(listDevices).mockResolvedValue([
      device(), device({ id: "d2", name: "Back gate", last_seen_at: minutesAgo(20) }), device({ id: "d3", name: "Old tablet", is_active: false }),
    ]);
    render(<StaffAttendanceDevices locale="en" />);
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(within(rows[1]).getByText("Active")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Offline")).toBeInTheDocument();
    expect(within(rows[3]).getByText("Revoked")).toBeInTheDocument();
    expect(within(rows[3]).queryByRole("button", { name: /Revoke/ })).not.toBeInTheDocument();
  });

  it("shows an error with Retry when the list fails, never an empty list", async () => {
    jest.mocked(listDevices).mockRejectedValueOnce(failure).mockResolvedValue([device()]);
    render(<StaffAttendanceDevices locale="en" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Server fault.");
    expect(screen.queryByText("No entrance screens have been paired yet.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Main gate")).toBeInTheDocument();
    expect(listDevices).toHaveBeenCalledTimes(2);
  });

  it("shows the pairing code once, then hides it after dismissal", async () => {
    jest.mocked(listDevices).mockResolvedValue([]);
    jest.mocked(pairDevice).mockResolvedValue({ device: device(), device_token: "secret-token-xyz" });
    render(<StaffAttendanceDevices locale="en" />);
    await screen.findByText("No entrance screens have been paired yet.");
    await pairMainGate();
    await waitFor(() => expect(pairDevice).toHaveBeenCalledWith({ campus_id: "c1", name: "Main gate" }, "tok", "en"));
    expect(await screen.findByText("secret-token-xyz")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy pairing code" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "I have saved it — hide the code" }));
    expect(screen.queryByText("secret-token-xyz")).not.toBeInTheDocument();
    expect(await screen.findByText("Main gate")).toBeInTheDocument();
  });

  it("uses this browser as the entrance screen: stores the token and opens /entrance", async () => {
    jest.mocked(listDevices).mockResolvedValue([]);
    jest.mocked(pairDevice).mockResolvedValue({ device: device(), device_token: "secret-token-xyz" });
    render(<StaffAttendanceDevices locale="en" />);
    await pairMainGate();
    await userEvent.click(await screen.findByRole("button", { name: "Use this browser as the entrance screen" }));
    expect(window.localStorage.getItem(ENTRANCE_TOKEN_KEY)).toBe("secret-token-xyz");
    expect(push).toHaveBeenCalledWith("/entrance");
  });

  it("revokes a device after confirmation", async () => {
    jest.mocked(listDevices).mockResolvedValue([device()]);
    jest.mocked(revokeDevice).mockResolvedValue(device({ is_active: false }));
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    render(<StaffAttendanceDevices locale="en" />);
    await userEvent.click(await screen.findByRole("button", { name: "Revoke Main gate" }));
    expect(confirm).toHaveBeenCalled();
    await waitFor(() => expect(revokeDevice).toHaveBeenCalledWith("d1", "tok", "en"));
    expect(await screen.findByText("Revoked")).toBeInTheDocument();
    confirm.mockRestore();
  });

  it("does not revoke when the confirmation is declined", async () => {
    jest.mocked(listDevices).mockResolvedValue([device()]);
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    render(<StaffAttendanceDevices locale="en" />);
    await userEvent.click(await screen.findByRole("button", { name: "Revoke Main gate" }));
    expect(revokeDevice).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("keeps the list when only the campuses fail to load, and offers Retry for the pair form", async () => {
    jest.mocked(listDevices).mockResolvedValue([device()]);
    jest.mocked(listCampuses).mockRejectedValueOnce(failure).mockResolvedValue([campus]);
    render(<StaffAttendanceDevices locale="en" />);
    expect(await screen.findByText("Main gate")).toBeInTheDocument();
    expect(await screen.findByText("Server fault.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Campus")).toBeInTheDocument();
  });
});

describe("StaffAttendanceDevices offline clock", () => {
  afterEach(() => { jest.useRealTimers(); });

  it("flips a quiet screen to Offline without a reload", async () => {
    jest.useFakeTimers();
    jest.mocked(listDevices).mockResolvedValue([device({ last_seen_at: minutesAgo(4) })]);
    render(<StaffAttendanceDevices locale="en" />);
    expect(await screen.findByText("Active")).toBeInTheDocument();
    await act(async () => { jest.advanceTimersByTime(90_000); });
    expect(screen.getByText("Offline")).toBeInTheDocument();
  });
});
