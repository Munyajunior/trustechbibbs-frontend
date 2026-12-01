"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";
import {
  getMyLearningQuizAttempt, gradeLearningQuiz, listLearningQuizAttempts, listLearningQuizzes,
  saveLearningQuiz, saveLearningQuizAnswers, startLearningQuiz, submitLearningQuiz,
  type LearningQuiz, type LearningQuizAttempt, type LearningQuizInput,
} from "@/lib/api/learning";
import type { Locale } from "@/lib/api/types";

const copy = {
  en: { title: "Quizzes", add: "Create quiz", edit: "Edit", save: "Save quiz", cancel: "Cancel", empty: "No quizzes are available yet.", failed: "The quiz service is unavailable.", titleEn: "Title (English)", titleFr: "Title (French)", instructionsEn: "Instructions (English)", instructionsFr: "Instructions (French)", opens: "Opens", closes: "Closes", duration: "Minutes", count: "Random questions", publish: "Publish quiz", draft: "Draft", start: "Start quiz", resume: "Resume", submit: "Submit answers", saved: "Answers saved", saving: "Saving answers…", pending: "Awaiting lecturer grading", score: "Score", remaining: "Time remaining", expired: "Time expired", attempts: "Attempts", grade: "Grade written answers", gradeSave: "Save grades", student: "Student", points: "points", true: "True", false: "False" },
  fr: { title: "Quiz", add: "Créer un quiz", edit: "Modifier", save: "Enregistrer le quiz", cancel: "Annuler", empty: "Aucun quiz disponible.", failed: "Le service de quiz est indisponible.", titleEn: "Titre (anglais)", titleFr: "Titre (français)", instructionsEn: "Consignes (anglais)", instructionsFr: "Consignes (français)", opens: "Ouverture", closes: "Fermeture", duration: "Minutes", count: "Questions aléatoires", publish: "Publier le quiz", draft: "Brouillon", start: "Commencer", resume: "Reprendre", submit: "Rendre les réponses", saved: "Réponses enregistrées", saving: "Enregistrement…", pending: "En attente de correction", score: "Note", remaining: "Temps restant", expired: "Temps écoulé", attempts: "Tentatives", grade: "Noter les réponses écrites", gradeSave: "Enregistrer les notes", student: "Étudiant", points: "points", true: "Vrai", false: "Faux" },
};
const localized = (en: string, fr: string | null, locale: Locale) => locale === "fr" && fr ? fr : en;
const inputDate = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fresh = (): LearningQuizInput => ({ title_en: "", title_fr: null, instructions_en: null, instructions_fr: null, opens_at: new Date(Date.now() + 3600000).toISOString(), closes_at: new Date(Date.now() + 86400000).toISOString(), duration_minutes: 30, question_count: 5, is_published: false });

export function QuizWorkspace({ courseId, token, locale, canEdit }: { courseId: string; token: string; locale: Locale; canEdit: boolean }) {
  const t = copy[locale];
  const [quizzes, setQuizzes] = useState<LearningQuiz[] | null>(null);
  const [draft, setDraft] = useState<LearningQuizInput | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<LearningQuizAttempt | null>(null);
  const [attempts, setAttempts] = useState<LearningQuizAttempt[]>([]);
  const [responses, setResponses] = useState<Record<string, string | boolean>>({});
  const [scores, setScores] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(0);
  const [saved, setSaved] = useState(false);
  const answerRevision = useRef(0);
  const expiryChecked = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    listLearningQuizzes(courseId, token, locale).then((rows) => { if (active) setQuizzes(rows); }).catch(() => { if (active) setError(t.failed); });
    return () => { active = false; };
  }, [courseId, token, locale, t.failed]);
  useEffect(() => {
    const interval = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    if (canEdit) {
      listLearningQuizAttempts(courseId, selected, token, locale).then((rows) => { if (active) setAttempts(rows); }).catch(() => { if (active) setError(t.failed); });
    } else {
      getMyLearningQuizAttempt(courseId, selected, token, locale).then((row) => { if (active) { setAttempt(row); setResponses(row.responses); } }).catch((caught) => { if (active && (!(caught instanceof ApiError) || caught.status !== 404)) setError(t.failed); });
    }
    return () => { active = false; };
  }, [selected, courseId, token, locale, canEdit, t.failed]);
  useEffect(() => {
    if (!selected || !attempt || attempt.status !== "IN_PROGRESS" || !dirty) return;
    const revision = answerRevision.current;
    const timer = setTimeout(() => {
      setSaving(true);
      saveLearningQuizAnswers(courseId, selected, responses, token, locale)
        .then((row) => { if (revision === answerRevision.current) { setAttempt(row); setSaved(true); setDirty(false); } })
        .catch((caught) => { if (revision === answerRevision.current) setError(caught instanceof ApiError ? caught.localizedMessage(locale) : t.failed); })
        .finally(() => { if (revision === answerRevision.current) setSaving(false); });
    }, 700);
    return () => clearTimeout(timer);
  }, [responses, dirty, attempt, selected, courseId, token, locale, t.failed]);
  const explain = (caught: unknown) => caught instanceof ApiError ? caught.localizedMessage(locale) : t.failed;
  function chooseQuiz(id: string) {
    answerRevision.current += 1; expiryChecked.current = null;
    setSelected(id); setAttempt(null); setAttempts([]); setResponses({}); setDirty(false); setSaved(false);
  }
  async function saveQuiz() {
    if (!draft) return;
    setBusy(true); setError(null);
    try { await saveLearningQuiz(courseId, draft, token, locale, editingId); setQuizzes(await listLearningQuizzes(courseId, token, locale)); setDraft(null); setEditingId(undefined); }
    catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  async function start() {
    if (!selected) return;
    setBusy(true); setError(null);
    try { const row = await startLearningQuiz(courseId, selected, token, locale); setAttempt(row); setResponses(row.responses); }
    catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  async function submit() {
    if (!selected || !attempt) return;
    setBusy(true); setError(null);
    try { answerRevision.current += 1; const row = await submitLearningQuiz(courseId, selected, responses, token, locale); setAttempt(row); setDirty(false); }
    catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  async function grade(row: LearningQuizAttempt) {
    if (!selected) return;
    setBusy(true); setError(null);
    try {
      await gradeLearningQuiz(courseId, selected, row.id,
        Object.fromEntries(row.questions.filter((q) => ["SHORT_ANSWER", "ESSAY"].includes(q.question_type) && String(row.responses[q.id] ?? "").trim()).map((q) => [q.id, scores[`${row.id}:${q.id}`] ?? "0"])), token, locale);
      setAttempts(await listLearningQuizAttempts(courseId, selected, token, locale));
    } catch (caught) { setError(explain(caught)); } finally { setBusy(false); }
  }
  const chosen = quizzes?.find((quiz) => quiz.id === selected);
  const remaining = attempt ? Math.max(0, Math.ceil((new Date(attempt.expires_at).getTime() - clock) / 1000)) : 0;
  useEffect(() => {
    if (!selected || !attempt || attempt.status !== "IN_PROGRESS" || remaining > 0 || expiryChecked.current === attempt.id) return;
    expiryChecked.current = attempt.id;
    getMyLearningQuizAttempt(courseId, selected, token, locale).then((row) => { setAttempt(row); setResponses(row.responses); setDirty(false); }).catch(() => setError(t.failed));
  }, [remaining, attempt, selected, courseId, token, locale, t.failed]);
  const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200";
  return <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold">{t.title}</h2>{canEdit && !draft && <button type="button" onClick={() => { setDraft(fresh()); setEditingId(undefined); }} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.add}</button>}</div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {quizzes?.length === 0 && <p className="mt-4 text-sm text-slate-600">{t.empty}</p>}
    <div className="mt-4 grid gap-3 sm:grid-cols-2">{quizzes?.map((quiz) => <button key={quiz.id} type="button" onClick={() => chooseQuiz(quiz.id)} className={`rounded-xl border p-4 text-left ${selected === quiz.id ? "border-blue-700 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}><span className="font-semibold">{localized(quiz.title_en, quiz.title_fr, locale)}</span>{!quiz.is_published && <span className="ml-2 text-xs text-amber-700">{t.draft}</span>}<span className="mt-1 block text-xs text-slate-600">{new Date(quiz.opens_at).toLocaleString(locale)} – {new Date(quiz.closes_at).toLocaleString(locale)} · {quiz.duration_minutes} min</span></button>)}</div>
    {canEdit && chosen && !draft && <button type="button" onClick={() => { setDraft({ title_en: chosen.title_en, title_fr: chosen.title_fr, instructions_en: chosen.instructions_en, instructions_fr: chosen.instructions_fr, opens_at: chosen.opens_at, closes_at: chosen.closes_at, duration_minutes: chosen.duration_minutes, question_count: chosen.question_count, is_published: chosen.is_published }); setEditingId(chosen.id); }} className="mt-4 text-sm font-semibold text-blue-800 underline">{t.edit}</button>}
    {canEdit && draft && <form onSubmit={(event) => { event.preventDefault(); void saveQuiz(); }} className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
      <label className="text-sm font-medium">{t.titleEn}<input required minLength={2} value={draft.title_en} onChange={(event) => setDraft({ ...draft, title_en: event.target.value })} className={field} /></label>
      <label className="text-sm font-medium">{t.titleFr}<input value={draft.title_fr ?? ""} onChange={(event) => setDraft({ ...draft, title_fr: event.target.value || null })} className={field} /></label>
      <label className="text-sm font-medium">{t.instructionsEn}<textarea value={draft.instructions_en ?? ""} onChange={(event) => setDraft({ ...draft, instructions_en: event.target.value || null })} className={field} /></label>
      <label className="text-sm font-medium">{t.instructionsFr}<textarea value={draft.instructions_fr ?? ""} onChange={(event) => setDraft({ ...draft, instructions_fr: event.target.value || null })} className={field} /></label>
      <label className="text-sm font-medium">{t.opens}<input type="datetime-local" required value={inputDate(draft.opens_at)} onChange={(event) => setDraft({ ...draft, opens_at: new Date(event.target.value).toISOString() })} className={field} /></label>
      <label className="text-sm font-medium">{t.closes}<input type="datetime-local" required value={inputDate(draft.closes_at)} onChange={(event) => setDraft({ ...draft, closes_at: new Date(event.target.value).toISOString() })} className={field} /></label>
      <label className="text-sm font-medium">{t.duration}<input type="number" min={1} max={240} required value={draft.duration_minutes} onChange={(event) => setDraft({ ...draft, duration_minutes: Number(event.target.value) })} className={field} /></label>
      <label className="text-sm font-medium">{t.count}<input type="number" min={1} max={100} required value={draft.question_count} onChange={(event) => setDraft({ ...draft, question_count: Number(event.target.value) })} className={field} /></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={draft.is_published} onChange={(event) => setDraft({ ...draft, is_published: event.target.checked })} />{t.publish}</label>
      <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t.save}</button><button type="button" onClick={() => setDraft(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">{t.cancel}</button></div>
    </form>}
    {!canEdit && chosen && !attempt && <button type="button" disabled={busy || clock < new Date(chosen.opens_at).getTime() || clock >= new Date(chosen.closes_at).getTime()} onClick={() => void start()} className="mt-5 rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t.start}</button>}
    {!canEdit && attempt && <div className="mt-5 space-y-4 border-t border-slate-200 pt-5"><div className="flex flex-wrap justify-between gap-2 text-sm font-semibold"><span>{attempt.status === "IN_PROGRESS" ? `${t.remaining}: ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : attempt.status === "SUBMITTED" ? t.pending : `${t.score}: ${attempt.final_score}`}</span>{attempt.status === "IN_PROGRESS" && <span role="status">{saving ? t.saving : saved ? t.saved : ""}</span>}</div>{attempt.questions.map((question, index) => <fieldset key={question.id} disabled={attempt.status !== "IN_PROGRESS" || remaining === 0} className="rounded-xl border border-slate-200 p-4"><legend className="font-semibold">{index + 1}. {localized(question.prompt_en, question.prompt_fr, locale)} · {question.points} {t.points}</legend>{question.question_type === "MULTIPLE_CHOICE" ? <div className="mt-3 space-y-2">{question.options?.map((option) => <label key={option.key} className="flex gap-2 text-sm"><input type="radio" name={question.id} checked={responses[question.id] === option.key} onChange={() => { answerRevision.current += 1; setResponses({ ...responses, [question.id]: option.key }); setDirty(true); setSaved(false); }} />{localized(option.label_en, option.label_fr, locale)}</label>)}</div> : question.question_type === "TRUE_FALSE" ? <div className="mt-3 flex gap-5">{[true, false].map((value) => <label key={String(value)} className="flex gap-2 text-sm"><input type="radio" name={question.id} checked={responses[question.id] === value} onChange={() => { answerRevision.current += 1; setResponses({ ...responses, [question.id]: value }); setDirty(true); setSaved(false); }} />{value ? t.true : t.false}</label>)}</div> : <textarea maxLength={10000} value={String(responses[question.id] ?? "")} onChange={(event) => { answerRevision.current += 1; setResponses({ ...responses, [question.id]: event.target.value }); setDirty(true); setSaved(false); }} className={field} />}</fieldset>)}{attempt.status === "IN_PROGRESS" && <button type="button" disabled={busy || remaining === 0} onClick={() => void submit()} className="rounded-xl bg-blue-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{t.submit}</button>}</div>}
    {canEdit && chosen && <div className="mt-5 border-t border-slate-200 pt-5"><h3 className="font-semibold">{t.attempts} ({attempts.length})</h3><div className="mt-3 space-y-4">{attempts.map((row) => <article key={row.id} className="rounded-xl border border-slate-200 p-4"><p className="text-sm font-semibold">{t.student}: {row.student_record_id} · {row.status} {row.final_score && `· ${t.score}: ${row.final_score}`}</p>{row.questions.map((question) => <div key={question.id} className="mt-3 text-sm"><p className="font-medium">{localized(question.prompt_en, question.prompt_fr, locale)}</p><p className="whitespace-pre-wrap text-slate-600">{String(row.responses[question.id] ?? "—")}</p>{row.status === "SUBMITTED" && ["SHORT_ANSWER", "ESSAY"].includes(question.question_type) && String(row.responses[question.id] ?? "").trim() && <label className="mt-2 block">{t.grade} / {question.points}<input type="number" min={0} max={question.points} step="0.01" value={scores[`${row.id}:${question.id}`] ?? "0"} onChange={(event) => setScores({ ...scores, [`${row.id}:${question.id}`]: event.target.value })} className={`${field} max-w-28`} /></label>}</div>)}{row.status === "SUBMITTED" && <button type="button" disabled={busy} onClick={() => void grade(row)} className="mt-3 rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.gradeSave}</button>}</article>)}</div></div>}
  </section>;
}
