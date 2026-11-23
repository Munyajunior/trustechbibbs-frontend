import { render, screen } from "@testing-library/react";

import { LecturerPortalShell } from "@/components/features/lecturer-portal-shell";
import { handlePasswordChangeRequired } from "@/lib/password-change";
import { ApiError } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

jest.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (namespace: string) => (key: string) => {
    const messages = jest.requireActual("@/messages/en.json");
    return String(`${namespace}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages));
  },
}));
jest.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
  usePathname: () => "/lecturer",
}));
jest.mock("@/lib/api/auth", () => ({ changePassword: jest.fn() }));

const session = (roles: string[], must_change_password = false) =>
  useAuthStore.setState({ accessToken: "tok", user: { id: "u", email: "l@t.test", full_name: "L", roles, must_change_password } });

describe("lecturer portal guard", () => {
  it("shows the password change to a lecturer who must change it, not the portal", () => {
    session(["lecturer"], true);
    render(<LecturerPortalShell><p>portal body</p></LecturerPortalShell>);
    expect(screen.getByLabelText("New password")).toBeInTheDocument();
    expect(screen.queryByText("portal body")).not.toBeInTheDocument();
  });

  it("shows the portal to a lecturer without a pending password change", () => {
    session(["lecturer"], false);
    render(<LecturerPortalShell><p>portal body</p></LecturerPortalShell>);
    expect(screen.getByText("portal body")).toBeInTheDocument();
  });

  it("shows the access card to a non-lecturer", () => {
    session(["student"]);
    render(<LecturerPortalShell><p>portal body</p></LecturerPortalShell>);
    expect(screen.getByText("Lecturer access only")).toBeInTheDocument();
    expect(screen.queryByText("portal body")).not.toBeInTheDocument();
  });

  it("flags the session when a portal call answers PASSWORD_CHANGE_REQUIRED", () => {
    session(["lecturer"], false);
    const error = new ApiError(403, { code: "PASSWORD_CHANGE_REQUIRED", message_en: "x", message_fr: "x", details: [], reference_id: "r" });
    expect(handlePasswordChangeRequired(error)).toBe(true);
    expect(useAuthStore.getState().user?.must_change_password).toBe(true);
    expect(handlePasswordChangeRequired(new Error("other"))).toBe(false);
  });
});
