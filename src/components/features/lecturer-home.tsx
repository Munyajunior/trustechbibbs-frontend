"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { getToday, signIn, signOut, type LecturerMeeting, type Presence, type TodayView } from "@/lib/api/attendance";
import { ApiError } from "@/lib/api/client";
import type { Locale } from "@/lib/api/types";
import { handlePasswordChangeRequired } from "@/lib/password-change";
import { useAuthStore } from "@/stores/auth-store";

const CODE_PATTERN = /^\d{6}$/;
const CAMPUS_TIME_ZONE = "Africa/Douala";
const STALE_STATE_CODES = new Set(["ALREADY_SIGNED_IN", "NOT_SIGNED_IN"]);

const clock = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: CAMPUS_TIME_ZONE }).format(new Date(iso));

export function LecturerHome({ locale }: { locale: Locale }) {
  const t = useTranslations("lecturer");
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = useAuthStore((state) => state.accessToken);
  const [today, setToday] = useState<TodayView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [code, setCode] = useState(() => (searchParams.get("code") ?? "").replace(/\D/g, "").slice(0, 6));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // The deep-link code is consumed exactly once: stripped from the URL at once, submitted after the day loads.
  const [linkCode] = useState(() => searchParams.get("code"));
  const [actionError, setActionError] = useState<string | null>(() => (linkCode !== null && !CODE_PATTERN.test(linkCode) ? t("home.codeInvalid") : null));
  const stripped = useRef(false);
  const consumed = useRef(false);
  // `t` may change identity between renders; effects read it through a ref so they do not refire.
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; });

  useEffect(() => {
    if (linkCode === null || stripped.current) return;
    stripped.current = true;
    router.replace("/lecturer");
  }, [linkCode, router]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    getToday(token, locale)
      .then((result) => { if (active) { setToday(result); setLoadError(null); } })
      .catch((caught) => { if (active && !handlePasswordChangeRequired(caught)) setLoadError(caught instanceof ApiError ? caught.localizedMessage(locale) : tRef.current("home.loadError")); });
    return () => { active = false; };
  }, [token, locale, attempt]);

  const submit = useCallback(async (value: string, signedIn: boolean) => {
    if (!token) return;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    try {
      const presence: Presence = await (signedIn ? signOut : signIn)(value, token, locale);
      const last = presence.intervals[presence.intervals.length - 1];
      const stamp = signedIn ? (last?.signed_out_at ?? last?.signed_in_at) : last?.signed_in_at;
      setNotice(tRef.current(signedIn ? "home.signedOutOk" : "home.signedInOk", { time: stamp ? clock(stamp, locale) : "", campus: presence.campus_name }));
      setCode("");
      try { setToday(await getToday(token, locale)); setLoadError(null); } catch { setToday((current) => (current ? { ...current, signed_in: !signedIn } : current)); }
    } catch (caught) {
      if (handlePasswordChangeRequired(caught)) return;
      setActionError(caught instanceof ApiError ? caught.localizedMessage(locale) : tRef.current("home.actionError"));
      // The day changed elsewhere (another tab or device): reload it so the button matches the server.
      if (caught instanceof ApiError && caught.status === 409 && STALE_STATE_CODES.has(caught.code)) {
        try { setToday(await getToday(token, locale)); } catch { /* keep the current view; the error is already shown */ }
      }
    } finally {
      setBusy(false);
    }
  }, [token, locale]);

  useEffect(() => {
    if (linkCode === null || consumed.current || !today) return;
    consumed.current = true;
    // Deferred so the submit's state updates are not made synchronously inside the effect body.
    if (CODE_PATTERN.test(linkCode)) void Promise.resolve().then(() => submit(linkCode, today.signed_in));
  }, [linkCode, today, submit]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!today || busy) return;
    if (!CODE_PATTERN.test(code)) { setNotice(null); setActionError(t("home.codeInvalid")); return; }
    void submit(code, today.signed_in);
  }

  const room = (lecture: LecturerMeeting) => {
    if (lecture.classroom_name && lecture.classroom_code) return t("home.room", { code: lecture.classroom_code, name: lecture.classroom_name });
    if (lecture.classroom_name) return t("home.roomName", { name: lecture.classroom_name });
    return t("home.noRoom");
  };

  return (
    <section className="mx-auto max-w-2xl" aria-labelledby="lecturer-home-title">
      <h1 id="lecturer-home-title" className="font-display text-2xl font-semibold text-gray-900">{t("home.title")}</h1>
      {loadError && (
        <div role="alert" className="mt-4 rounded-xl bg-error-light p-4 text-error">
          <p>{loadError}</p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => { setLoadError(null); setAttempt((n) => n + 1); }}>{t("common.retry")}</Button>
        </div>
      )}
      {!today && !loadError && <p className="mt-4 text-gray-600" role="status">{t("common.loading")}</p>}
      {today && (
        <>
          <p className="mt-3 text-gray-700" role="status">{today.signed_in ? t("home.statusIn") : t("home.statusOut")}</p>
          <form onSubmit={onSubmit} className="mt-5 space-y-4 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
            <div>
              <label htmlFor="lecturer-code" className="block text-sm font-medium text-gray-900">{t("home.codeLabel")}</label>
              <input
                id="lecturer-code" name="code" value={code} autoFocus autoComplete="one-time-code"
                inputMode="numeric" pattern="[0-9]*" maxLength={6} aria-describedby="lecturer-code-hint"
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                className="mt-2 block w-full rounded-xl border border-gray-300 px-4 py-4 text-center font-mono text-3xl tracking-[.4em] outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
              <p id="lecturer-code-hint" className="mt-2 text-sm text-gray-600">{t("home.codeHint")}</p>
            </div>
            <Button type="submit" disabled={busy} className="h-14 w-full text-lg">
              {busy ? t("home.working") : today.signed_in ? t("home.signOut") : t("home.signIn")}
            </Button>
            <div aria-live="polite">
              {notice && <p className="rounded-xl bg-green-50 p-4 text-green-800">{notice}</p>}
              {actionError && <p role="alert" className="rounded-xl bg-error-light p-4 text-error">{actionError}</p>}
            </div>
          </form>
          <div className="mt-8">
            <h2 className="font-display text-xl font-semibold text-gray-900">{t("home.lecturesTitle")}</h2>
            {today.lectures.length === 0 ? <p className="mt-3 text-gray-600">{t("home.noLectures")}</p> : (
              <ul className="mt-3 space-y-3">
                {today.lectures.map((lecture) => (
                  <li key={lecture.meeting_id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
                    <p className="font-medium text-gray-900">
                      {`${lecture.starts_at.slice(0, 5)}–${lecture.ends_at.slice(0, 5)} · ${t(`home.types.${lecture.session_type}`)} · ${lecture.course_code} · ${room(lecture)}`}
                    </p>
                    <p className="text-gray-600">{locale === "fr" ? lecture.course_name_fr || lecture.course_name_en : lecture.course_name_en}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
