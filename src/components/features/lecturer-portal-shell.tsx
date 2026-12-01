"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import { StaffPasswordChange } from "@/components/features/staff-password-change";
import { Container } from "@/components/shared/container";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/lib/api/types";
import { hasLecturerPortalRole, hasStaffWorkspaceRole } from "@/lib/staff-roles";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const TABS = [
  { href: "/lecturer", key: "home" },
  { href: "/lecturer/sessions", key: "sessions" },
  { href: "/lecturer/timetable", key: "timetable" },
  { href: "/lecturer/learning", key: "learning" },
  { href: "/lecturer/contracts", key: "contracts" },
] as const;

/** Guards the lecturer portal (role `lecturer`) and provides its tab navigation. */
export function LecturerPortalShell({ children }: { children: ReactNode }) {
  const t = useTranslations("lecturer");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const token = useAuthStore((state) => state.accessToken);
  const roles = useAuthStore((state) => state.user?.roles) ?? [];
  const mustChangePassword = useAuthStore((state) => state.user?.must_change_password) ?? false;

  if (!token || !hasLecturerPortalRole(roles)) return (
    <Container className="py-12 sm:py-16">
      <section className="mx-auto max-w-xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <h1 className="font-display text-2xl font-semibold text-gray-900">{t("access.title")}</h1>
        <p className="mt-3 text-gray-600">{t("access.body")}</p>
        <Link href="/login" className="mt-6 inline-flex h-11 items-center rounded-md bg-primary px-5 text-sm font-medium text-white">{t("access.signIn")}</Link>
      </section>
    </Container>
  );

  // New lecturers must set their own password first; the API refuses everything else until they do.
  if (mustChangePassword) return <StaffPasswordChange locale={locale} />;

  return (
    <Container className="py-6 sm:py-10">
      <nav aria-label={t("nav.label")} className="mb-6 flex flex-wrap items-center gap-2">
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href} href={tab.href} aria-current={active ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium", active ? "bg-primary text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50")}
            >
              {t(`nav.${tab.key}`)}
            </Link>
          );
        })}
        {hasStaffWorkspaceRole(roles) && <Link href="/staff" className="ml-auto text-sm font-medium text-primary hover:underline">{t("nav.staffWorkspace")}</Link>}
      </nav>
      {children}
    </Container>
  );
}
