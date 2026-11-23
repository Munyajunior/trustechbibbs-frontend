"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { TimetableGrid } from "@/components/features/timetable-grid";
import { Button } from "@/components/ui/button";
import { getMyTimetable } from "@/lib/api/attendance";
import { ApiError } from "@/lib/api/client";
import type { TimetableEntry } from "@/lib/api/course-registration";
import type { Locale } from "@/lib/api/types";
import { handlePasswordChangeRequired } from "@/lib/password-change";
import { useAuthStore } from "@/stores/auth-store";

export function LecturerTimetable({ locale }: { locale: Locale }) {
  const t = useTranslations("lecturer");
  const token = useAuthStore((state) => state.accessToken);
  const [entries, setEntries] = useState<TimetableEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; });

  useEffect(() => {
    if (!token) return;
    let active = true;
    getMyTimetable(token, locale)
      .then((result) => { if (active) { setEntries(result); setError(null); } })
      .catch((caught) => { if (active && !handlePasswordChangeRequired(caught)) setError(caught instanceof ApiError ? caught.localizedMessage(locale) : tRef.current("timetable.loadError")); });
    return () => { active = false; };
  }, [token, locale, attempt]);

  return (
    <section aria-labelledby="lecturer-timetable-title">
      <h1 id="lecturer-timetable-title" className="font-display text-2xl font-semibold text-gray-900">{t("timetable.title")}</h1>
      <p className="mt-2 text-sm text-gray-600 print:hidden">{t("timetable.intro")}</p>
      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-error-light p-4 text-error">
          <p>{error}</p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>{t("common.retry")}</Button>
        </div>
      )}
      {!entries && !error && <p className="mt-4 text-gray-600" role="status">{t("common.loading")}</p>}
      {entries && entries.length === 0 && <p className="mt-4 text-gray-600">{t("timetable.empty")}</p>}
      {entries && entries.length > 0 && <TimetableGrid entries={entries} locale={locale} />}
    </section>
  );
}
