"use client";

import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api/client";
import { deleteLearningQuestion, listLearningQuestions, saveLearningQuestion, type LearningQuestion, type LearningQuestionInput } from "@/lib/api/learning";
import type { Locale } from "@/lib/api/types";

const labels = {
  en: { title: "Question bank", add: "Add question", save: "Save question", cancel: "Cancel", edit: "Edit", remove: "Remove", prompt: "Question (English)", promptFr: "Question (French)", points: "Points", type: "Question type", options: "Answer options", answer: "Correct answer", empty: "No questions in this course yet.", error: "Could not load the question bank.", mc: "Multiple choice", tf: "True or false", short: "Short answer", essay: "Essay", true: "True", false: "False", confirm: "Remove this question?" },
  fr: { title: "Banque de questions", add: "Ajouter une question", save: "Enregistrer", cancel: "Annuler", edit: "Modifier", remove: "Retirer", prompt: "Question (anglais)", promptFr: "Question (français)", points: "Points", type: "Type de question", options: "Choix de réponse", answer: "Bonne réponse", empty: "Aucune question pour ce cours.", error: "Impossible de charger les questions.", mc: "Choix multiple", tf: "Vrai ou faux", short: "Réponse courte", essay: "Dissertation", true: "Vrai", false: "Faux", confirm: "Retirer cette question ?" },
};
const keys = ["a", "b", "c", "d"];
function fresh(): LearningQuestionInput {
  return { question_type: "MULTIPLE_CHOICE", prompt_en: "", prompt_fr: null, points: "1", options: keys.map((key) => ({ key, label_en: "", label_fr: null })), answer_key: { key: "a" } };
}

export function QuestionBank({ courseId, token, locale }: { courseId: string; token: string; locale: Locale }) {
  const t = labels[locale];
  const [rows, setRows] = useState<LearningQuestion[] | null>(null);
  const [draft, setDraft] = useState<LearningQuestionInput | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    listLearningQuestions(courseId, token, locale).then((data) => { if (active) setRows(data); }).catch(() => { if (active) setError(t.error); });
    return () => { active = false; };
  }, [courseId, token, locale, t.error]);
  const explain = (caught: unknown) => caught instanceof ApiError ? caught.localizedMessage(locale) : t.error;
  async function save() {
    if (!draft) return;
    setBusy(true); setError(null);
    try {
      const payload = { ...draft, options: draft.question_type === "MULTIPLE_CHOICE" ? draft.options : null, answer_key: draft.question_type === "MULTIPLE_CHOICE" || draft.question_type === "TRUE_FALSE" ? draft.answer_key : null };
      await saveLearningQuestion(courseId, payload, token, locale, editingId);
      setRows(await listLearningQuestions(courseId, token, locale)); setDraft(null); setEditingId(undefined);
    } catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm(t.confirm)) return;
    setBusy(true); setError(null);
    try { await deleteLearningQuestion(courseId, id, token, locale); setRows(await listLearningQuestions(courseId, token, locale)); }
    catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200";
  return <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold">{t.title}</h2>{!draft && <button type="button" onClick={() => setDraft(fresh())} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.add}</button>}</div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {rows?.length === 0 && !draft && <p className="mt-4 text-sm text-slate-600">{t.empty}</p>}
    <div className="mt-4 space-y-3">{rows?.map((row) => <article key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-800">{row.question_type.replaceAll("_", " ")} · {row.points} {t.points.toLowerCase()}</p><p className="mt-1 font-medium">{locale === "fr" && row.prompt_fr ? row.prompt_fr : row.prompt_en}</p></div><div className="flex gap-3"><button type="button" onClick={() => { setDraft({ question_type: row.question_type, prompt_en: row.prompt_en, prompt_fr: row.prompt_fr, options: row.options, answer_key: row.answer_key, points: row.points }); setEditingId(row.id); }} className="text-sm font-semibold text-blue-800 underline">{t.edit}</button><button type="button" disabled={busy} onClick={() => void remove(row.id)} className="text-sm font-semibold text-red-700 underline">{t.remove}</button></div></div></article>)}</div>
    {draft && <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
      <label className="text-sm font-medium">{t.type}<select value={draft.question_type} onChange={(event) => { const type = event.target.value as LearningQuestionInput["question_type"]; setDraft({ ...draft, question_type: type, options: type === "MULTIPLE_CHOICE" ? fresh().options : null, answer_key: type === "MULTIPLE_CHOICE" ? { key: "a" } : type === "TRUE_FALSE" ? { value: true } : null }); }} className={field}><option value="MULTIPLE_CHOICE">{t.mc}</option><option value="TRUE_FALSE">{t.tf}</option><option value="SHORT_ANSWER">{t.short}</option><option value="ESSAY">{t.essay}</option></select></label>
      <label className="text-sm font-medium">{t.points}<input type="number" min="0.01" max="1000" step="0.01" required value={draft.points} onChange={(event) => setDraft({ ...draft, points: event.target.value })} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t.prompt}<textarea required minLength={2} maxLength={5000} value={draft.prompt_en} onChange={(event) => setDraft({ ...draft, prompt_en: event.target.value })} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t.promptFr}<textarea maxLength={5000} value={draft.prompt_fr ?? ""} onChange={(event) => setDraft({ ...draft, prompt_fr: event.target.value || null })} className={field} /></label>
      {draft.question_type === "MULTIPLE_CHOICE" && <div className="space-y-3 sm:col-span-2"><p className="text-sm font-medium">{t.options}</p>{draft.options?.map((option, index) => <div key={option.key} className="grid gap-2 sm:grid-cols-[2rem_1fr_1fr]"><span className="pt-2 text-sm font-bold uppercase">{option.key}</span><input aria-label={`${t.options} ${option.key} English`} required maxLength={500} value={option.label_en} onChange={(event) => setDraft({ ...draft, options: draft.options?.map((item, itemIndex) => itemIndex === index ? { ...item, label_en: event.target.value } : item) ?? null })} className={field} /><input aria-label={`${t.options} ${option.key} French`} maxLength={500} value={option.label_fr ?? ""} onChange={(event) => setDraft({ ...draft, options: draft.options?.map((item, itemIndex) => itemIndex === index ? { ...item, label_fr: event.target.value || null } : item) ?? null })} className={field} /></div>)}<label className="block text-sm font-medium">{t.answer}<select value={draft.answer_key?.key ?? "a"} onChange={(event) => setDraft({ ...draft, answer_key: { key: event.target.value } })} className={field}>{keys.map((key) => <option key={key} value={key}>{key.toUpperCase()}</option>)}</select></label></div>}
      {draft.question_type === "TRUE_FALSE" && <label className="text-sm font-medium sm:col-span-2">{t.answer}<select value={String(draft.answer_key?.value ?? true)} onChange={(event) => setDraft({ ...draft, answer_key: { value: event.target.value === "true" } })} className={field}><option value="true">{t.true}</option><option value="false">{t.false}</option></select></label>}
      <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t.save}</button><button type="button" onClick={() => { setDraft(null); setEditingId(undefined); }} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">{t.cancel}</button></div>
    </form>}
  </section>;
}
