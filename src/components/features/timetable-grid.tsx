"use client";

import { useTranslations } from "next-intl";

import type { TimetableEntry } from "@/lib/api/course-registration";
import type { Locale } from "@/lib/api/types";

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Day-grouped weekly timetable, shared by the student and lecturer portals (presentational only). */
export function TimetableGrid({ entries, locale }: { entries: TimetableEntry[]; locale: Locale }) {
  const t = useTranslations("student.timetable");

  const room = (entry: TimetableEntry) => {
    if (entry.classroom_name && entry.classroom_code) return t("room", { code: entry.classroom_code, name: entry.classroom_name });
    if (entry.classroom_name) return t("roomName", { name: entry.classroom_name });
    return t("noRoom");
  };
  const summary = (entry: TimetableEntry) => [
    `${entry.starts_at.slice(0, 5)}–${entry.ends_at.slice(0, 5)}`,
    t(`types.${entry.session_type}`),
    entry.course_code,
    room(entry),
    entry.lecturer_name,
  ].filter(Boolean).join(" · ");

  return (
    <div className="mt-5 grid gap-4 md:grid-cols-7 md:gap-2 print:grid-cols-7">
      {DAYS.map((day) => {
        const slots = entries.filter((entry) => entry.day_of_week === day);
        return (
          <div key={day} className={`${slots.length === 0 ? "hidden md:block " : ""}rounded-xl border border-gray-100 p-3`}>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">{t(`days.${day}`)}</h3>
            <ul className="mt-2 space-y-3">
              {slots.map((entry, index) => (
                <li key={`${entry.course_code}-${entry.starts_at}-${index}`} className="text-sm">
                  <p className="font-medium text-gray-900">{summary(entry)}</p>
                  <p className="text-gray-600">{locale === "fr" ? entry.course_name_fr || entry.course_name_en : entry.course_name_en}</p>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
