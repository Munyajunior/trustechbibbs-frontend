"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { TimetableGrid } from "@/components/features/timetable-grid";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { getMyTimetable, type TimetableEntry } from "@/lib/api/course-registration";
import type { Locale } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

export function StudentTimetable({ locale }: { locale: Locale }) {
  const t = useTranslations("student.timetable");
  const token = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const isStudent = !!user?.roles.includes("student");
  const [entries, setEntries] = useState<TimetableEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !isStudent) return;
    let active = true;
    getMyTimetable(token, locale)
      .then((result) => { if (active) { setEntries(result); setError(null); } })
      .catch((caught) => { if (active) setError(caught instanceof ApiError ? caught.localizedMessage(locale) : t("loadError")); });
    return () => { active = false; };
  }, [token, isStudent, locale, t]);

  return (
    <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 print:border-0 print:p-0" aria-labelledby="student-timetable-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="student-timetable-title" className="font-display text-2xl font-semibold">{t("title")}</h2>
        {entries && entries.length > 0 && <Button type="button" variant="outline" className="print:hidden" onClick={() => window.print()}>{t("print")}</Button>}
      </div>
      <p className="mt-2 text-sm text-gray-600 print:hidden">{t("intro")}</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-error-light p-4 text-error">{error}</p>}
      {!entries && !error && <p className="mt-4 text-gray-600">{t("loading")}</p>}
      {entries && entries.length === 0 && <p className="mt-4 text-gray-600">{t("empty")}</p>}
      {entries && entries.length > 0 && <TimetableGrid entries={entries} locale={locale} />}
    </section>
  );
}
