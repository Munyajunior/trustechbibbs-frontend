"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { listCampuses, type Campus } from "@/lib/api/academic-schedule";
import { ENTRANCE_TOKEN_KEY, listDevices, pairDevice, revokeDevice, type EntranceDevice } from "@/lib/api/attendance";
import type { Locale } from "@/lib/api/types";
import { hrErrorMessage } from "@/lib/hr-ui";
import { useAuthStore } from "@/stores/auth-store";

const DEVICE_ROLES = ["discipline_master", "admin", "super_admin"];
/** A screen not heard from for this long is flagged offline. */
const OFFLINE_AFTER_MS = 5 * 60_000;

const selectClass = "h-11 w-full rounded-md border border-gray-300 bg-white px-3";

/** Pair campus entrance screens, see whether they are alive, and revoke them. */
export function StaffAttendanceDevices({ locale }: { locale: Locale }) {
  const t = useTranslations("attendanceDevices");
  const router = useRouter();
  const token = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const authorized = !!token && (user?.roles ?? []).some((role) => DEVICE_ROLES.includes(role));

  const [devices, setDevices] = useState<EntranceDevice[] | null>(null);
  // The failure itself is kept (not its message) so the effects do not depend on `t`; a failed load never reads as an empty list.
  const [loadFailure, setLoadFailure] = useState<{ cause: unknown } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [campuses, setCampuses] = useState<Campus[] | null>(null);
  const [campusFailure, setCampusFailure] = useState<{ cause: unknown } | null>(null);
  const [campusAttempt, setCampusAttempt] = useState(0);
  const [campusId, setCampusId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The device token exists only here, until dismissed; the API never returns it again.
  const [paired, setPaired] = useState<{ name: string; token: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Keep the Offline badge honest while the page stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!authorized || !token) return;
    let active = true;
    listDevices({}, token, locale)
      .then((rows) => { if (active) { setDevices(rows); setLoadFailure(null); setNow(Date.now()); } })
      .catch((caught) => { if (active) setLoadFailure({ cause: caught }); });
    return () => { active = false; };
  }, [authorized, token, locale, attempt]);

  useEffect(() => {
    if (!authorized || !token) return;
    let active = true;
    listCampuses(token, locale)
      .then((rows) => { if (active) { setCampuses(rows.filter((row) => row.is_active)); setCampusFailure(null); } })
      .catch((caught) => { if (active) setCampusFailure({ cause: caught }); });
    return () => { active = false; };
  }, [authorized, token, locale, campusAttempt]);

  if (!authorized || !token) return <Container className="py-10"><p role="alert" className="rounded-md bg-error-light p-4 text-error">{t("noAccess")}</p></Container>;

  const campusName = (row: Campus) => (locale === "fr" ? row.name_fr || row.name_en : row.name_en);
  const isOffline = (row: EntranceDevice) => row.is_active && (!row.last_seen_at || now - new Date(row.last_seen_at).getTime() > OFFLINE_AFTER_MS);
  const formatSeen = (value: string | null) => value ? new Date(value).toLocaleString(locale === "fr" ? "fr-FR" : "en-GB") : t("never");

  async function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const screenName = name.trim();
    if (!campusId || !screenName) { setError(t("fieldsRequired")); setNotice(null); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await pairDevice({ campus_id: campusId, name: screenName }, token, locale);
      setDevices((current) => [result.device, ...(current ?? [])]);
      setPaired({ name: result.device.name, token: result.device_token });
      setName("");
    } catch (caught) { setError(hrErrorMessage(caught, locale, t("saveError"))); } finally { setBusy(false); }
  }

  async function revoke(row: EntranceDevice) {
    if (!token || busy || !window.confirm(t("revokeConfirm", { name: row.name }))) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const saved = await revokeDevice(row.id, token, locale);
      setDevices((current) => (current ?? []).map((item) => item.id === saved.id ? saved : item));
      setNotice(t("revokedNotice"));
    } catch (caught) { setError(hrErrorMessage(caught, locale, t("saveError"))); } finally { setBusy(false); }
  }

  function useThisBrowser() {
    if (!paired) return;
    window.localStorage.setItem(ENTRANCE_TOKEN_KEY, paired.token);
    setPaired(null);
    router.push("/entrance");
  }

  async function copy() {
    if (!paired) return;
    setNotice(null);
    try { await navigator.clipboard.writeText(paired.token); setError(null); setNotice(t("copied")); }
    catch { setError(t("copyFailed")); }
  }

  return <Container className="py-8 lg:py-10">
    <div className="mb-6"><h1 className="font-display text-3xl font-semibold text-gray-900">{t("title")}</h1><p className="mt-2 max-w-2xl text-gray-600">{t("intro")}</p></div>
    {error && <p role="alert" className="mb-4 rounded-md bg-error-light p-3 text-error">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-md bg-primary-subtle p-3 text-primary">{notice}</p>}

    {paired && <section aria-labelledby="paired-title" className="mb-6 rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
      <h2 id="paired-title" className="font-display text-xl font-semibold">{t("tokenTitle", { name: paired.name })}</h2>
      <p className="mt-1 text-sm text-gray-700">{t("tokenWarning")}</p>
      <p className="mt-3 break-all rounded-md bg-white p-3 font-mono text-sm select-all" data-testid="device-token">{paired.token}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" onClick={useThisBrowser}>{t("useBrowser")}</Button>
        <Button type="button" variant="outline" onClick={() => void copy()}>{t("copy")}</Button>
        <Button type="button" variant="outline" onClick={() => setPaired(null)}>{t("dismiss")}</Button>
      </div>
    </section>}

    <section aria-labelledby="pair-title" className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
      <h2 id="pair-title" className="font-display text-xl font-semibold">{t("pairTitle")}</h2>
      {campusFailure ? <div role="alert" className="mt-3 rounded-md bg-error-light p-3 text-error"><p>{hrErrorMessage(campusFailure.cause, locale, t("campusesError"))}</p><Button type="button" variant="outline" className="mt-2" onClick={() => { setCampusFailure(null); setCampusAttempt((value) => value + 1); }}>{t("retry")}</Button></div>
        : !campuses ? <p role="status" className="mt-3 text-gray-600">{t("loading")}</p>
        : <form onSubmit={(event) => void pair(event)} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
          <div><Label htmlFor="device-campus">{t("campus")}</Label><select id="device-campus" value={campusId} onChange={(event) => setCampusId(event.target.value)} className={selectClass}><option value="">{t("chooseCampus")}</option>{campuses.map((row) => <option key={row.id} value={row.id}>{campusName(row)}</option>)}</select></div>
          <div><Label htmlFor="device-name">{t("name")}</Label><Input id="device-name" value={name} maxLength={100} placeholder={t("namePlaceholder")} onChange={(event) => setName(event.target.value)} /></div>
          <Button type="submit" disabled={busy}>{busy ? t("pairing") : t("pairSubmit")}</Button>
        </form>}
    </section>

    <section aria-label={t("title")} className="rounded-2xl border border-gray-200 bg-white p-5">
      {loadFailure ? <div role="alert" className="rounded-md bg-error-light p-3 text-error"><p>{hrErrorMessage(loadFailure.cause, locale, t("loadError"))}</p><Button type="button" variant="outline" className="mt-2" onClick={() => { setLoadFailure(null); setAttempt((value) => value + 1); }}>{t("retry")}</Button></div>
        : !devices ? <p role="status" className="text-gray-600">{t("loading")}</p>
        : devices.length === 0 ? <p className="text-gray-600">{t("empty")}</p>
        : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-600"><th scope="col" className="py-2 pr-3">{t("name")}</th><th scope="col" className="py-2 pr-3">{t("campus")}</th><th scope="col" className="py-2 pr-3">{t("status")}</th><th scope="col" className="py-2 pr-3">{t("lastSeen")}</th><th scope="col" className="py-2"><span className="sr-only">{t("actions")}</span></th></tr></thead>
          <tbody>{devices.map((row) => <tr key={row.id} className="border-b border-gray-100">
            <td className="py-2 pr-3">{row.name}</td><td className="py-2 pr-3">{row.campus_name}</td>
            <td className="py-2 pr-3">{!row.is_active ? <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">{t("revoked")}</span>
              : isOffline(row) ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{t("offline")}</span>
              : <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">{t("active")}</span>}</td>
            <td className="py-2 pr-3">{formatSeen(row.last_seen_at)}</td>
            <td className="py-2">{row.is_active && <Button type="button" variant="outline" disabled={busy} aria-label={t("revokeFor", { name: row.name })} onClick={() => void revoke(row)}>{t("revoke")}</Button>}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </Container>;
}
