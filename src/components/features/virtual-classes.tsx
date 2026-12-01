"use client";

import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api/client";
import {
  joinLearningVirtualClass, listLearningVirtualCheckIns, listLearningVirtualClasses,
  saveLearningVirtualClass, type LearningVirtualCheckIn, type LearningVirtualClass,
  type LearningVirtualClassInput,
} from "@/lib/api/learning";
import type { Locale } from "@/lib/api/types";

const copy = {
  en: { title: "Virtual classes", add: "Schedule a class", edit: "Edit", save: "Save class", cancel: "Cancel", empty: "No virtual classes are scheduled.", failed: "Could not load virtual classes.", nameEn: "Title (English)", nameFr: "Title (French)", starts: "Starts", ends: "Ends", url: "Meeting link (Zoom, Google Meet or Jitsi)", publish: "Visible to students", draft: "Draft", checkins: "Join check-ins", join: "Request meeting link", open: "Open meeting", notOpen: "Joining opens 15 minutes before class.", note: "A join check-in records link access, not time spent in the video call." },
  fr: { title: "Cours virtuels", add: "Planifier un cours", edit: "Modifier", save: "Enregistrer le cours", cancel: "Annuler", empty: "Aucun cours virtuel planifié.", failed: "Impossible de charger les cours virtuels.", nameEn: "Titre (anglais)", nameFr: "Titre (français)", starts: "Début", ends: "Fin", url: "Lien de réunion (Zoom, Google Meet ou Jitsi)", publish: "Visible par les étudiants", draft: "Brouillon", checkins: "Ouvertures du lien", join: "Obtenir le lien", open: "Ouvrir la réunion", notOpen: "Le lien est disponible 15 minutes avant le cours.", note: "L'ouverture du lien ne confirme pas la durée de présence dans la réunion." },
};
const localized = (en: string, fr: string | null, locale: Locale) => locale === "fr" && fr ? fr : en;
const inputDate = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fresh = (): LearningVirtualClassInput => ({
  title_en: "", title_fr: null,
  starts_at: new Date(Date.now() + 3600000).toISOString(),
  ends_at: new Date(Date.now() + 7200000).toISOString(),
  join_url: "", is_published: false,
});

export function VirtualClasses({ courseId, token, locale, canEdit }: {
  courseId: string; token: string; locale: Locale; canEdit: boolean;
}) {
  const t = copy[locale];
  const [classes, setClasses] = useState<LearningVirtualClass[] | null>(null);
  const [draft, setDraft] = useState<LearningVirtualClassInput | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [checkins, setCheckins] = useState<Record<string, LearningVirtualCheckIn[]>>({});
  const [ready, setReady] = useState<Record<string, string>>({});
  const [clock, setClock] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    listLearningVirtualClasses(courseId, token, locale).then((rows) => { if (active) setClasses(rows); }).catch(() => { if (active) setError(t.failed); });
    return () => { active = false; };
  }, [courseId, token, locale, t.failed]);
  useEffect(() => {
    const interval = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const explain = (caught: unknown) => caught instanceof ApiError ? caught.localizedMessage(locale) : t.failed;
  async function save() {
    if (!draft) return;
    setBusy(true); setError(null);
    try { await saveLearningVirtualClass(courseId, draft, token, locale, editingId); setClasses(await listLearningVirtualClasses(courseId, token, locale)); setDraft(null); setEditingId(undefined); }
    catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  async function join(id: string) {
    setBusy(true); setError(null);
    try { const row = await joinLearningVirtualClass(courseId, id, token, locale); setReady({ ...ready, [id]: row.join_url }); }
    catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  async function showCheckins(id: string) {
    try { const rows = await listLearningVirtualCheckIns(courseId, id, token, locale); setCheckins({ ...checkins, [id]: rows }); }
    catch (caught) { setError(explain(caught)); }
  }
  const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200";
  return <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold">{t.title}</h2>{canEdit && !draft && <button type="button" onClick={() => { setDraft(fresh()); setEditingId(undefined); }} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.add}</button>}</div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {classes?.length === 0 && <p className="mt-4 text-sm text-slate-600">{t.empty}</p>}
    <div className="mt-4 space-y-3">{classes?.map((row) => {
      const joinOpen = clock >= new Date(row.starts_at).getTime() - 15 * 60_000 && clock <= new Date(row.ends_at).getTime();
      return <article key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{localized(row.title_en, row.title_fr, locale)} {!row.is_published && <span className="text-xs text-amber-700">{t.draft}</span>}</h3><p className="mt-1 text-sm text-slate-600">{row.provider.replaceAll("_", " ")} · {new Date(row.starts_at).toLocaleString(locale)} – {new Date(row.ends_at).toLocaleString(locale)}</p></div>{canEdit && clock < new Date(row.starts_at).getTime() && <button type="button" onClick={() => { setDraft({ title_en: row.title_en, title_fr: row.title_fr, starts_at: row.starts_at, ends_at: row.ends_at, join_url: row.join_url ?? "", is_published: row.is_published }); setEditingId(row.id); }} className="text-sm font-semibold text-blue-800 underline">{t.edit}</button>}</div>
        {canEdit ? <div className="mt-3"><a href={row.join_url ?? "#"} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-blue-800 underline">{t.open}</a><button type="button" onClick={() => void showCheckins(row.id)} className="ml-4 text-sm font-semibold text-blue-800 underline">{t.checkins}</button>{checkins[row.id] && <div className="mt-3 text-sm"><p className="text-slate-600">{t.note}</p><ul className="mt-2 space-y-1">{checkins[row.id].map((entry) => <li key={entry.student_record_id}>{entry.student_name} ({entry.student_number}) · {new Date(entry.checked_in_at).toLocaleString(locale)}</li>)}</ul></div>}</div> : <div className="mt-3">{ready[row.id] && joinOpen ? <a href={ready[row.id]} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.open}</a> : <button type="button" disabled={busy || !joinOpen} onClick={() => void join(row.id)} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t.join}</button>}{!joinOpen && <p className="mt-2 text-xs text-slate-500">{t.notOpen}</p>}</div>}
      </article>;
    })}</div>
    {canEdit && draft && <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
      <label className="text-sm font-medium">{t.nameEn}<input required minLength={2} maxLength={255} value={draft.title_en} onChange={(event) => setDraft({ ...draft, title_en: event.target.value })} className={field} /></label>
      <label className="text-sm font-medium">{t.nameFr}<input maxLength={255} value={draft.title_fr ?? ""} onChange={(event) => setDraft({ ...draft, title_fr: event.target.value || null })} className={field} /></label>
      <label className="text-sm font-medium">{t.starts}<input type="datetime-local" required value={inputDate(draft.starts_at)} onChange={(event) => { if (event.target.value) setDraft({ ...draft, starts_at: new Date(event.target.value).toISOString() }); }} className={field} /></label>
      <label className="text-sm font-medium">{t.ends}<input type="datetime-local" required value={inputDate(draft.ends_at)} onChange={(event) => { if (event.target.value) setDraft({ ...draft, ends_at: new Date(event.target.value).toISOString() }); }} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t.url}<input type="url" required value={draft.join_url} onChange={(event) => setDraft({ ...draft, join_url: event.target.value })} placeholder="https://meet.google.com/…" className={field} /></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={draft.is_published} onChange={(event) => setDraft({ ...draft, is_published: event.target.checked })} />{t.publish}</label>
      <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t.save}</button><button type="button" onClick={() => { setDraft(null); setEditingId(undefined); }} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">{t.cancel}</button></div>
    </form>}
  </section>;
}
