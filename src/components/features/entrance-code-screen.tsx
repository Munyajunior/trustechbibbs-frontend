"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { toDataURL } from "qrcode";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { ENTRANCE_TOKEN_KEY, fetchEntranceCode } from "@/lib/api/attendance";
import { ApiError } from "@/lib/api/client";
import type { Locale } from "@/lib/api/types";

/** The backend allows 30 requests a minute per IP; one poll every 15 s leaves ample headroom. */
const POLL_MS = 15_000;
/** A request that has not answered by now is aborted so it cannot block the next poll. */
const REQUEST_TIMEOUT_MS = 10_000;
/** Smallest delay before the window-end refetch, so a zero/tiny `expires_in` cannot spin. */
const MIN_WINDOW_REFETCH_MS = 2_000;
/** Unpairing needs a deliberate press-and-hold of this long, then a confirmation. */
const UNPAIR_HOLD_MS = 3_000;
const CAMPUS_TIME_ZONE = "Africa/Douala";
const RING_RADIUS = 54;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

interface LiveCode { code: string; campusName: string; windowSeconds: number; expiresAt: number }
/** Set only after a failed fetch; `message` is the server's localized text when it sent one. */
interface Failure { message: string | null }

const grouped = (code: string) => (code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code);

/** Full-screen rotating entrance code. Authenticated by a paired device token only; no staff login. */
export function EntranceCodeScreen({ locale }: { locale: Locale }) {
  const t = useTranslations("entrance");
  // undefined = not read from storage yet (avoids a pairing-form flash before hydration).
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [showDraft, setShowDraft] = useState(false);
  const [draftError, setDraftError] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [live, setLive] = useState<LiveCode | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [qr, setQr] = useState<{ code: string; url: string } | null>(null);
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const inFlight = useRef(false);
  const refresh = useRef<() => void>(() => undefined);
  const holdTimer = useRef<number | null>(null);
  const keepPairedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Reading browser storage after mount keeps server and first client render identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(window.localStorage.getItem(ENTRANCE_TOKEN_KEY));
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const controllers = new Set<AbortController>();
    const load = async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      const controller = new AbortController();
      controllers.add(controller);
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const data = await fetchEntranceCode(token, locale, controller.signal);
        if (!active) return;
        setLive({ code: data.code, campusName: data.campus_name, windowSeconds: data.window_seconds, expiresAt: Date.now() + data.expires_in * 1000 });
        setFailure(null); setRevoked(false);
      } catch (caught) {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) {
          window.localStorage.removeItem(ENTRANCE_TOKEN_KEY);
          setLive(null); setFailure(null); setToken(null); setRevoked(true);
        } else {
          // Keep the current code until it expires; the next poll retries.
          setFailure({ message: caught instanceof ApiError ? caught.localizedMessage(locale) : null });
        }
      } finally {
        window.clearTimeout(timeout);
        controllers.delete(controller);
        inFlight.current = false;
      }
    };
    const wake = () => {
      if (document.visibilityState === "hidden") return;
      // Timers are throttled in hidden tabs: re-read the clock now, then refetch at once.
      setNow(Date.now());
      void load();
    };
    refresh.current = () => void load();
    void load();
    const poll = window.setInterval(() => void load(), POLL_MS);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      active = false;
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      controllers.forEach((controller) => controller.abort());
      inFlight.current = false;
      refresh.current = () => undefined;
    };
  }, [token, locale]);

  // Tick for the clock and countdown ring.
  useEffect(() => {
    if (!token) return;
    const tick = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(tick);
  }, [token]);

  // Fetch the next code as soon as this one's window ends.
  const expiresAt = live?.expiresAt;
  useEffect(() => {
    if (expiresAt === undefined) return;
    const delay = Math.max(MIN_WINDOW_REFETCH_MS, expiresAt - Date.now() + 200);
    const timer = window.setTimeout(() => refresh.current(), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  const code = live?.code;
  useEffect(() => {
    if (!code) return;
    let active = true;
    toDataURL(`${window.location.origin}/${locale}/lecturer?code=${code}`, { margin: 1, width: 320, errorCorrectionLevel: "M" })
      .then((url) => { if (active) setQr({ code, url }); })
      .catch(() => { if (active) setQr(null); });
    return () => { active = false; };
  }, [code, locale]);

  const submitPairing = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value) { setDraftError(true); return; }
    window.localStorage.setItem(ENTRANCE_TOKEN_KEY, value);
    setDraft(""); setShowDraft(false); setDraftError(false); setRevoked(false); setLive(null); setFailure(null); setToken(value);
  }, [draft]);

  const cancelHold = useCallback(() => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }, []);

  function startHold() {
    if (holdTimer.current !== null || confirmUnpair) return;
    holdTimer.current = window.setTimeout(() => { holdTimer.current = null; setConfirmUnpair(true); }, UNPAIR_HOLD_MS);
  }

  useEffect(() => cancelHold, [cancelHold]);
  useEffect(() => { if (confirmUnpair) keepPairedRef.current?.focus(); }, [confirmUnpair]);

  function unpair() {
    cancelHold();
    window.localStorage.removeItem(ENTRANCE_TOKEN_KEY);
    setConfirmUnpair(false); setLive(null); setFailure(null); setToken(null); setRevoked(false);
  }

  const shell = "fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-auto bg-[#071a4d] px-6 py-8 text-white";
  if (token === undefined) return <div className={shell}><p role="status" className="text-blue-100">{t("loading")}</p></div>;

  if (!token) {
    return <div className={shell}>
      <form onSubmit={submitPairing} className="w-full max-w-md rounded-3xl bg-white p-8 text-gray-900 shadow-2xl">
        <h1 className="font-display text-2xl font-semibold">{t("pairTitle")}</h1>
        <p className="mt-2 text-sm text-gray-600">{t("pairIntro")}</p>
        {revoked && <p role="alert" className="mt-4 rounded-md bg-error-light p-3 text-sm text-error">{t("revoked")}</p>}
        <div className="mt-5"><Label htmlFor="entrance-pairing-code">{t("pairLabel")}</Label><Input id="entrance-pairing-code" type={showDraft ? "text" : "password"} value={draft} onChange={(event) => setDraft(event.target.value)} autoComplete="off" spellCheck={false} invalid={draftError} aria-describedby={draftError ? "entrance-pairing-error" : undefined} /></div>
        <label className="mt-2 flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={showDraft} onChange={(event) => setShowDraft(event.target.checked)} />{t("showCode")}</label>
        {draftError && <p id="entrance-pairing-error" role="alert" className="mt-2 text-sm text-error">{t("pairRequired")}</p>}
        <Button type="submit" className="mt-5" fullWidth>{t("pairSubmit")}</Button>
      </form>
    </div>;
  }

  // Validity is judged against the clock, never against what was last fetched: an expired code is not rendered.
  const remainingMs = live ? live.expiresAt - now : 0;
  const valid = !!live && remainingMs > 0;
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const progress = live && valid ? Math.min(1, remainingMs / (live.windowSeconds * 1000)) : 0;
  const clock = new Date(now).toLocaleTimeString(locale === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: CAMPUS_TIME_ZONE });

  return <div className={shell}>
    <section aria-labelledby="entrance-title" className="flex flex-col items-center">
      <h1 id="entrance-title" className="sr-only">{t("meta.title")}</h1>
      <header className="text-center">
        <p className="font-display text-3xl font-semibold sm:text-4xl">{live?.campusName ?? ""}</p>
        <p className="mt-2 text-xl tabular-nums text-blue-100">{clock}</p>
      </header>
      <div className="mt-8 flex flex-col items-center gap-8 lg:flex-row lg:gap-16">
        {valid && live ? <>
          <div className="flex flex-col items-center gap-6">
            <p className="font-mono text-7xl font-bold tabular-nums tracking-widest sm:text-8xl lg:text-9xl">{grouped(live.code)}</p>
            <div className="relative size-32" role="timer" aria-label={t("countdown", { seconds })}>
              <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
                <circle cx="60" cy="60" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="8" />
                <circle cx="60" cy="60" r={RING_RADIUS} fill="none" stroke="#fcd34d" strokeWidth="8" strokeLinecap="round" strokeDasharray={RING_LENGTH} strokeDashoffset={RING_LENGTH * (1 - progress)} />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-3xl font-semibold tabular-nums" aria-hidden="true">{seconds}</span>
            </div>
          </div>
          {qr && qr.code === live.code && <figure className="flex flex-col items-center gap-3">
            {/* A data URL, so next/image optimisation does not apply. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.url} alt={t("qrLabel")} width={280} height={280} className="size-56 rounded-2xl bg-white p-2 sm:size-72" />
            <figcaption className="max-w-xs text-center text-sm text-blue-100">{t("qrHint")}</figcaption>
          </figure>}
        </> : <div role="status" className="text-center">
          <p className="text-4xl font-semibold text-amber-300">{failure ? t("reconnecting") : live ? t("updating") : t("loading")}</p>
          {failure?.message && <p className="mt-3 text-base text-blue-100">{failure.message}</p>}
        </div>}
      </div>
    </section>
    {valid && failure?.message && <p role="status" className="mt-6 text-sm text-amber-200">{failure.message}</p>}
    {/* A passing tap must not unpair the screen: press and hold for 3 s, then confirm. */}
    <button
      type="button"
      aria-describedby="entrance-unpair-hint"
      onPointerDown={startHold} onPointerUp={cancelHold} onPointerLeave={cancelHold} onPointerCancel={cancelHold} onBlur={cancelHold}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => { if ((event.key === "Enter" || event.key === " ") && !event.repeat) { event.preventDefault(); startHold(); } }}
      onKeyUp={(event) => { if (event.key === "Enter" || event.key === " ") cancelHold(); }}
      className="mt-10 select-none text-[11px] text-blue-200/40 underline underline-offset-2 hover:text-blue-100/70"
    >{t("unpair")}</button>
    <span id="entrance-unpair-hint" className="sr-only">{t("unpairHint")}</span>
    {confirmUnpair && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-6">
      <div role="alertdialog" aria-modal="true" aria-labelledby="entrance-unpair-title" aria-describedby="entrance-unpair-body" className="w-full max-w-sm rounded-2xl bg-white p-6 text-gray-900 shadow-2xl">
        <h2 id="entrance-unpair-title" className="font-display text-xl font-semibold">{t("unpairConfirmTitle")}</h2>
        <p id="entrance-unpair-body" className="mt-2 text-sm text-gray-600">{t("unpairConfirmBody")}</p>
        <div className="mt-5 flex justify-end gap-3">
          <Button ref={keepPairedRef} type="button" variant="outline" onClick={() => setConfirmUnpair(false)}>{t("unpairCancel")}</Button>
          <Button type="button" onClick={unpair}>{t("unpairConfirm")}</Button>
        </div>
      </div>
    </div>}
  </div>;
}
