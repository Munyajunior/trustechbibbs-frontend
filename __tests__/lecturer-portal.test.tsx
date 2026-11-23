import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LecturerContracts } from "@/components/features/lecturer-contracts";
import { LecturerHome } from "@/components/features/lecturer-home";
import { LecturerSessions } from "@/components/features/lecturer-sessions";
import { getToday, listMySessions, signIn, signOut, type TodayView } from "@/lib/api/attendance";
import { ApiError } from "@/lib/api/client";
import { listMyContracts, type LecturerContractDetail } from "@/lib/api/hr";
import { hasLecturerPortalRole, homePathForRoles } from "@/lib/staff-roles";
import { useAuthStore } from "@/stores/auth-store";

jest.mock("next-intl", () => ({
  useTranslations: (namespace: string) => {
    const messages = jest.requireActual("@/messages/en.json");
    return (key: string, values: Record<string, string | number> = {}) => {
      const text = String(`${namespace}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages));
      return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    };
  },
}));
const replace = jest.fn();
const routerStub = { replace, push: jest.fn() };
jest.mock("@/i18n/navigation", () => ({ useRouter: () => routerStub }));
let query = "";
jest.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
jest.mock("@/lib/api/attendance", () => ({
  ...jest.requireActual("@/lib/api/attendance"),
  getToday: jest.fn(), signIn: jest.fn(), signOut: jest.fn(), listMySessions: jest.fn(),
}));
jest.mock("@/lib/api/hr", () => ({ ...jest.requireActual("@/lib/api/hr"), listMyContracts: jest.fn() }));

const apiError = (code: string, status: number, en: string) =>
  new ApiError(status, { code, message_en: en, message_fr: `${en} (fr)`, details: [], reference_id: "r" });
const today = (overrides: Partial<TodayView> = {}): TodayView => ({ date: "2026-11-23", presence: null, signed_in: false, lectures: [], ...overrides });
const presence = {
  id: "p", campus_id: "c", campus_name: "Douala Campus", presence_date: "2026-11-23", late_minutes: 0, early_leave_minutes: 0, flags: [],
  intervals: [{ signed_in_at: "2026-11-23T07:30:00Z", signed_out_at: null }],
};

beforeEach(() => {
  jest.resetAllMocks();
  query = "";
  useAuthStore.setState({ accessToken: "tok", user: { id: "u", email: "l@t.test", full_name: "L", roles: ["lecturer"] } });
});

describe("post-login redirect", () => {
  it("sends a lecturer-only account to the lecturer portal", () => {
    expect(homePathForRoles(["lecturer"])).toBe("/lecturer");
    expect(hasLecturerPortalRole(["lecturer"])).toBe(true);
  });
  it("keeps staff who also lecture on the staff workspace", () => {
    expect(homePathForRoles(["department_head", "lecturer"])).toBe("/staff");
  });
  it("keeps student first and applicants on admissions status", () => {
    expect(homePathForRoles(["student", "lecturer"])).toBe("/student");
    expect(homePathForRoles(["applicant"])).toBe("/admissions/status");
  });
});

describe("lecturer home", () => {
  it("auto-submits a ?code= deep link once and strips it from the URL", async () => {
    query = "code=123456";
    jest.mocked(getToday).mockResolvedValue(today());
    jest.mocked(signIn).mockResolvedValue(presence);
    const view = render(<LecturerHome locale="en" />);

    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
    expect(signIn).toHaveBeenCalledWith("123456", "tok", "en");
    expect(replace).toHaveBeenCalledWith("/lecturer");
    expect(await screen.findByText(/Signed in at .* on Douala Campus\./)).toBeInTheDocument();

    view.rerender(<LecturerHome locale="en" />);
    await act(async () => { await Promise.resolve(); });
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("shows the invalid-code message for a ?code= that is not 6 digits and does not submit it", async () => {
    query = "code=12ab";
    jest.mocked(getToday).mockResolvedValue(today());
    render(<LecturerHome locale="en" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the 6-digit code shown at the entrance.");
    expect(signIn).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("shows Sign out when already signed in and sends the typed code to sign-out", async () => {
    jest.mocked(getToday).mockResolvedValue(today({ signed_in: true }));
    jest.mocked(signOut).mockResolvedValue({ ...presence, intervals: [{ signed_in_at: "2026-11-23T07:30:00Z", signed_out_at: "2026-11-23T15:00:00Z" }] });
    render(<LecturerHome locale="en" />);
    const input = await screen.findByLabelText("Code shown at the campus entrance");
    expect(input).toHaveAttribute("inputmode", "numeric");
    await userEvent.type(input, "654321");
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith("654321", "tok", "en"));
    expect(await screen.findByText(/Signed out at .* on Douala Campus\./)).toBeInTheDocument();
  });

  it("renders the server's lockout message and the day's lectures", async () => {
    jest.mocked(getToday).mockResolvedValue(today({
      lectures: [{
        meeting_id: "m", section_id: "s", campus_id: "c", session_type: "CM", starts_at: "08:00:00", ends_at: "10:00:00",
        course_code: "INF201", course_name_en: "Algorithms", course_name_fr: null, section_code: "A", classroom_name: "Amphi A", classroom_code: "A101",
      }],
    }));
    jest.mocked(signIn).mockRejectedValue(apiError("SIGN_IN_LOCKED", 429, "Too many wrong codes. Try again in 15 minutes."));
    render(<LecturerHome locale="en" />);
    expect(await screen.findByText("08:00–10:00 · CM · INF201 · Room A101 (Amphi A)")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Code shown at the campus entrance"), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many wrong codes. Try again in 15 minutes.");
  });

  it.each([
    ["ALREADY_SIGNED_IN", "You are already signed in on this campus.", false, "Sign out"],
    ["NOT_SIGNED_IN", "You are not signed in today.", true, "Sign in"],
  ])("reloads the day after a 409 %s so the button flips", async (errorCode, message, signedIn, flipped) => {
    jest.mocked(getToday).mockResolvedValueOnce(today({ signed_in: signedIn })).mockResolvedValue(today({ signed_in: !signedIn }));
    const action = signedIn ? signOut : signIn;
    jest.mocked(action).mockRejectedValue(apiError(errorCode, 409, message));
    render(<LecturerHome locale="en" />);
    await userEvent.type(await screen.findByLabelText("Code shown at the campus entrance"), "123456");
    await userEvent.click(screen.getByRole("button", { name: signedIn ? "Sign out" : "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(await screen.findByRole("button", { name: flipped })).toBeInTheDocument();
    expect(getToday).toHaveBeenCalledTimes(2);
  });

  it("shows a load error with Retry instead of an empty day", async () => {
    jest.mocked(getToday).mockRejectedValueOnce(new Error("boom")).mockResolvedValue(today());
    render(<LecturerHome locale="en" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your day. Please try again.");
    expect(screen.queryByText(/no lectures/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("You have no lectures scheduled today.")).toBeInTheDocument();
  });
});

describe("lecturer sessions", () => {
  it("shows the failure with Retry, then the list with status badge, hours and flags", async () => {
    jest.mocked(listMySessions).mockRejectedValueOnce(new Error("boom")).mockResolvedValue({
      items: [{
        id: "s1", session_date: "2026-11-10", section_id: "x", meeting_id: null, course_code: "INF201", course_name_en: "Algorithms", course_name_fr: null,
        section_code: "A", session_type: "TD", scheduled_start: "08:00:00", scheduled_end: "10:00:00", claimed_hours: "2.00", flags: ["LATE"], verification_status: "ADJUSTED",
      }],
      pagination: { page: 1, per_page: 50, total: 1, total_pages: 1, has_next: false, has_previous: false },
    });
    render(<LecturerSessions locale="en" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your sessions. Please try again.");
    expect(screen.queryByText("No teaching sessions in this month.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Adjusted")).toBeInTheDocument();
    expect(screen.getByText("2 h claimed")).toBeInTheDocument();
    expect(screen.getByText("Late")).toBeInTheDocument();
  });
});

describe("lecturer sessions month picker", () => {
  it("falls back to the current month when the field is cleared, never staying on Loading", async () => {
    jest.mocked(listMySessions).mockResolvedValue({ items: [], pagination: { page: 1, per_page: 50, total: 0, total_pages: 0, has_next: false, has_previous: false } });
    render(<LecturerSessions locale="en" />);
    expect(await screen.findByText("No teaching sessions in this month.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Month"));
    expect(await screen.findByText("No teaching sessions in this month.")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });
});

describe("lecturer contracts", () => {
  it("renders contracts read-only with lines and rates", async () => {
    const contract: LecturerContractDetail = {
      id: "k", lecturer_id: "l", term_id: "t", contract_number: "C-2026-01", pay_basis: "PER_HOUR", rate_cm: 5000, rate_td: 4000, rate_tp: 3000,
      per_course_payment: null, status: "ACTIVE", void_reason: null, signed_on: "2026-09-01", created_at: "2026-09-01T00:00:00Z",
      lines: [{ id: "ln", section_id: "s", section_code: "A", course_id: "c", course_code: "INF201", course_name_en: "Algorithms", course_name_fr: null, planned_hours: "30.00", course_amount: null, completed_at: null }],
    };
    jest.mocked(listMyContracts).mockResolvedValue([contract]);
    render(<LecturerContracts locale="en" />);
    expect(await screen.findByText("Contract C-2026-01")).toBeInTheDocument();
    expect(screen.getByText(/INF201 · Algorithms · A · 30 planned hours/)).toBeInTheDocument();
    expect(screen.getByText(/CM: .*5,000.* per hour/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows the failure with Retry, never an empty state", async () => {
    jest.mocked(listMyContracts).mockRejectedValue(new Error("boom"));
    render(<LecturerContracts locale="en" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your contracts. Please try again.");
    expect(screen.queryByText("You have no contracts yet.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
