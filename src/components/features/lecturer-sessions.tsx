"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { listMySessions, type TeachingSession, type VerificationStatus } from "@/lib/api/attendance";
import { ApiError } from "@/lib/api/client";
import type { Locale, Paginated } from "@/lib/api/types";
import { handlePasswordChangeRequired } from "@/lib/password-change";
import { useAuthStore } from "@/stores/auth-store";

const BADGE: Record<VerificationStatus, string> = {
  PENDING: "bg-amber-100 text-amber-900",
  APPROVED: "bg-green-100 text-green-800",
  ADJUSTED: "bg-blue-100 text-blue-800",
  REJECTED: "bg-red-100 text-red-800",
};

/** The current `YYYY-MM` in campus (Douala) time, not the device zone. */
const currentMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Douala", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
const FLAGS = ["LATE", "EARLY_LEAVE", "NO_SIGN_OUT", "HOD_ADDED", "UNSCHEDULED"];
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

/** First and last calendar day of a `YYYY-MM` month, as ISO dates. */
function monthRange(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const last = new Date(year, mon, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function LecturerSessions({ locale }: { locale: Locale }) {
  const t = useTranslations("lecturer");
  const token = useAuthStore((state) => state.accessToken);
  const [chosenMonth, setMonth] = useState(currentMonth);
  // An empty or invalid picker value (cleared field) falls back to the current month.
  const month = MONTH_PATTERN.test(chosenMonth) ? chosenMonth : currentMonth();
  const [page, setPage] = useState(1);
  // The outcome is stored with the request it answers, so a stale or in-flight request reads as "loading".
  const [outcome, setOutcome] = useState<{ key: string; data?: Paginated<TeachingSession>; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; });
  const key = `${month}|${page}|${attempt}`;
  const current = outcome?.key === key ? outcome : null;
  const result = current?.data ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    if (!token) return;
    let active = true;
    listMySessions({ ...monthRange(month), page, per_page: 50 }, token, locale)
      .then((data) => { if (active) setOutcome({ key, data }); })
      .catch((caught) => { if (active && !handlePasswordChangeRequired(caught)) setOutcome({ key, error: caught instanceof ApiError ? caught.localizedMessage(locale) : tRef.current("sessions.loadError") }); });
    return () => { active = false; };
  }, [token, locale, month, page, key]);

  const totalPages = result?.pagination.total_pages ?? 1;

  return (
    <section className="mx-auto max-w-3xl" aria-labelledby="lecturer-sessions-title">
      <h1 id="lecturer-sessions-title" className="font-display text-2xl font-semibold text-gray-900">{t("sessions.title")}</h1>
      <div className="mt-4">
        <label htmlFor="lecturer-sessions-month" className="block text-sm font-medium text-gray-900">{t("sessions.month")}</label>
        <input
          id="lecturer-sessions-month" type="month" value={chosenMonth}
          onChange={(event) => { setMonth(event.target.value); setPage(1); }}
          className="mt-1 rounded-lg border border-gray-300 px-3 py-2"
        />
      </div>
      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-error-light p-4 text-error">
          <p>{error}</p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>{t("common.retry")}</Button>
        </div>
      )}
      {!result && !error && <p className="mt-4 text-gray-600" role="status">{t("common.loading")}</p>}
      {result && result.items.length === 0 && <p className="mt-4 text-gray-600">{t("sessions.empty")}</p>}
      {result && result.items.length > 0 && (
        <>
          <ul className="mt-4 space-y-3">
            {result.items.map((session) => (
              <li key={session.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-gray-900">
                    {`${session.session_date} · ${session.scheduled_start.slice(0, 5)}–${session.scheduled_end.slice(0, 5)} · ${t(`sessions.types.${session.session_type}`)} · ${session.course_code}`}
                  </p>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${BADGE[session.verification_status]}`}>{t(`sessions.status.${session.verification_status}`)}</span>
                </div>
                <p className="text-gray-600">{locale === "fr" ? session.course_name_fr || session.course_name_en : session.course_name_en}</p>
                <p className="mt-1 text-gray-700">{t("sessions.hours", { hours: String(Number(session.claimed_hours)) })}</p>
                {session.flags.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {session.flags.map((flag) => (
                      <li key={flag} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-700">{FLAGS.includes(flag) ? t(`sessions.flags.${flag}`) : flag}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between gap-3">
              <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t("sessions.previous")}</Button>
              <span className="text-sm text-gray-600">{t("sessions.page", { page, total: totalPages })}</span>
              <Button type="button" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>{t("sessions.next")}</Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
