"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/lib/api/client";
import {
  downloadLearningSubmission, gradeLearningSubmission, listLearningAssignments,
  listLearningSubmissions, returnLearningSubmission, saveLearningAssignment,
  submitLearningAssignment,
  type LearningAssignment, type LearningAssignmentInput, type LearningSubmission,
} from "@/lib/api/learning";
import type { Locale } from "@/lib/api/types";

const extensions = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ".mp3", ".mp4", ".zip"];
const copy = {
  en: {
    title: "Assignments", add: "Create assignment", edit: "Edit assignment", empty: "No assignments are available yet.",
    titleField: "Title (English)", titleFr: "Title (French)", instructions: "Instructions (English)", instructionsFr: "Instructions (French)",
    due: "Due date and time", max: "Maximum score", allowed: "Accepted file types", late: "Accept late submissions",
    penalty: "Late penalty, percent per day", resubmit: "Allow resubmission before the deadline", publish: "Publish assignment",
    rubric: "Marking rubric (optional)", criterion: "Criterion", points: "Maximum points", addCriterion: "Add criterion", remove: "Remove",
    save: "Save assignment", cancel: "Cancel", loading: "Loading assignments…", failed: "Could not load assignments. Please try again.",
    retry: "Retry", draft: "Draft", saved: "Saved.", submit: "Submit assignment", submitting: "Submitting…", file: "Submission file",
    fileLimit: "Use an accepted format, up to 25 MB.", mySubmissions: "My submissions", submissions: "Student submissions",
    noSubmissions: "No submissions yet.", afterDue: "Submissions become available to lecturers after the deadline.",
    download: "Download", grade: "Grade", raw: "Raw score", feedback: "Feedback (English)", feedbackFr: "Feedback (French)",
    returnGrade: "Return grade to student", returned: "Returned", lateBadge: "Late", attempt: "Attempt", score: "Score",
  },
  fr: {
    title: "Devoirs", add: "Créer un devoir", edit: "Modifier le devoir", empty: "Aucun devoir n’est disponible pour le moment.",
    titleField: "Titre (anglais)", titleFr: "Titre (français)", instructions: "Consignes (anglais)", instructionsFr: "Consignes (français)",
    due: "Date et heure limites", max: "Note maximale", allowed: "Types de fichiers acceptés", late: "Accepter les remises tardives",
    penalty: "Pénalité de retard, pourcentage par jour", resubmit: "Autoriser une nouvelle remise avant la date limite", publish: "Publier le devoir",
    rubric: "Barème de notation (facultatif)", criterion: "Critère", points: "Points maximum", addCriterion: "Ajouter un critère", remove: "Retirer",
    save: "Enregistrer le devoir", cancel: "Annuler", loading: "Chargement des devoirs…", failed: "Impossible de charger les devoirs. Veuillez réessayer.",
    retry: "Réessayer", draft: "Brouillon", saved: "Enregistré.", submit: "Remettre le devoir", submitting: "Envoi…", file: "Fichier à remettre",
    fileLimit: "Utilisez un format accepté, jusqu’à 25 Mo.", mySubmissions: "Mes remises", submissions: "Remises des étudiants",
    noSubmissions: "Aucune remise pour le moment.", afterDue: "Les remises seront accessibles aux enseignants après la date limite.",
    download: "Télécharger", grade: "Noter", raw: "Note brute", feedback: "Retour (anglais)", feedbackFr: "Retour (français)",
    returnGrade: "Publier la note à l’étudiant", returned: "Publié", lateBadge: "En retard", attempt: "Tentative", score: "Note",
  },
};

function localized(en: string, fr: string | null, locale: Locale) { return locale === "fr" && fr ? fr : en; }
function localInput(value: string): string {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function newDraft(): LearningAssignmentInput {
  return {
    title_en: "", title_fr: null, instructions_en: "", instructions_fr: null,
    due_at: new Date(Date.now() + 86_400_000).toISOString(), max_score: "100",
    allowed_extensions: [".pdf", ".docx"], allow_late: false,
    late_penalty_percent_per_day: 0, allow_resubmission: false,
    rubric: null, is_published: false,
  };
}

export function AssignmentWorkspace({ courseId, token, locale, canEdit }: {
  courseId: string; token: string; locale: Locale; canEdit: boolean;
}) {
  const t = copy[locale];
  const [assignments, setAssignments] = useState<LearningAssignment[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<LearningSubmission[] | null>(null);
  const [draft, setDraft] = useState<LearningAssignmentInput | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [file, setFile] = useState<File | null>(null);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [rawScore, setRawScore] = useState("");
  const [feedbackEn, setFeedbackEn] = useState("");
  const [feedbackFr, setFeedbackFr] = useState("");
  const [rubricScores, setRubricScores] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const initial = setTimeout(update, 0);
    const interval = setInterval(update, 60_000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, []);

  const explain = useCallback((caught: unknown) => caught instanceof ApiError ? caught.localizedMessage(locale) : t.failed, [locale, t.failed]);
  const reload = useCallback(async () => {
    try {
      const rows = await listLearningAssignments(courseId, token, locale);
      setAssignments(rows); setError(null);
      setSelectedId((previous) => rows.some((row) => row.id === previous) ? previous : rows[0]?.id ?? null);
    } catch (caught) { setError(explain(caught)); }
  }, [courseId, token, locale, explain]);
  useEffect(() => {
    let active = true;
    listLearningAssignments(courseId, token, locale)
      .then((rows) => { if (active) { setAssignments(rows); setSelectedId(rows[0]?.id ?? null); setSubmissions(null); setError(null); } })
      .catch((caught) => { if (active) setError(explain(caught)); });
    return () => { active = false; };
  }, [courseId, token, locale, explain]);
  const selected = assignments?.find((row) => row.id === selectedId);
  const reviewOpen = !!selected && new Date(selected.due_at).getTime() <= now;
  useEffect(() => {
    if (!selectedId || (canEdit && !reviewOpen)) return;
    let active = true;
    listLearningSubmissions(courseId, selectedId, token, locale, !canEdit)
      .then((rows) => { if (active) { setSubmissions(rows); setError(null); } })
      .catch((caught) => { if (active) setError(explain(caught)); });
    return () => { active = false; };
  }, [courseId, selectedId, token, locale, canEdit, reviewOpen, explain]);

  async function save() {
    if (!draft) return;
    setBusy(true); setError(null);
    try {
      const row = await saveLearningAssignment(courseId, draft, token, locale, editingId);
      await reload(); setSelectedId(row.id); setDraft(null); setEditingId(undefined); setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (!selected || !file) return;
    if (file.size > 25 * 1024 * 1024) { setError(t.fileLimit); return; }
    setBusy(true); setError(null);
    try {
      await submitLearningAssignment(courseId, selected.id, file, token, locale);
      setSubmissions(await listLearningSubmissions(courseId, selected.id, token, locale, true));
      setFile(null); setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function download(submission: LearningSubmission) {
    if (!selected) return;
    try {
      const blob = await downloadLearningSubmission(courseId, selected.id, submission.id, token, locale);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = submission.file_name;
      document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) { setError(explain(caught)); }
  }
  async function grade(submission: LearningSubmission) {
    if (!selected) return;
    setBusy(true); setError(null);
    try {
      await gradeLearningSubmission(courseId, selected.id, submission.id, {
        raw_score: rawScore, feedback_en: feedbackEn || null, feedback_fr: feedbackFr || null,
        rubric_scores: selected.rubric ? rubricScores : null,
      }, token, locale);
      setSubmissions(await listLearningSubmissions(courseId, selected.id, token, locale, false));
      setGradingId(null); setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function returnGrade(submission: LearningSubmission) {
    if (!selected) return;
    setBusy(true); setError(null);
    try {
      await returnLearningSubmission(courseId, selected.id, submission.id, token, locale);
      setSubmissions(await listLearningSubmissions(courseId, selected.id, token, locale, false));
      setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200";

  return <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="assignment-heading">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="assignment-heading" className="font-display text-xl font-semibold text-slate-900">{t.title}</h2>{canEdit && !draft && <button type="button" onClick={() => { setDraft(newDraft()); setEditingId(undefined); }} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.add}</button>}</div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" onClick={() => void reload()} className="ml-2 font-semibold underline">{t.retry}</button></p>}
    {notice && <p role="status" className="mt-3 text-sm font-medium text-emerald-700">{notice}</p>}
    {assignments === null && !error && <p role="status" className="mt-4 text-sm text-slate-600">{t.loading}</p>}
    {assignments?.length === 0 && <p className="mt-4 text-sm text-slate-600">{t.empty}</p>}
    {!!assignments?.length && <div className="mt-5 flex flex-wrap gap-2">{assignments.map((assignment) => <button key={assignment.id} type="button" onClick={() => { setSelectedId(assignment.id); setSubmissions(null); setGradingId(null); }} className={`rounded-xl border px-4 py-2 text-sm font-medium ${selectedId === assignment.id ? "border-blue-800 bg-blue-50 text-blue-900" : "border-slate-200 text-slate-700"}`}>{localized(assignment.title_en, assignment.title_fr, locale)}{!assignment.is_published && canEdit ? ` · ${t.draft}` : ""}</button>)}</div>}
    {selected && <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-display text-lg font-semibold text-slate-900">{localized(selected.title_en, selected.title_fr, locale)}</h3><p className="mt-1 text-sm text-slate-600">{t.due}: {new Date(selected.due_at).toLocaleString(locale)} · {t.max}: {selected.max_score}</p></div>{canEdit && <button type="button" onClick={() => { setDraft({ ...selected }); setEditingId(selected.id); }} className="text-sm font-semibold text-blue-800 underline">{t.edit}</button>}</div>
      <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{localized(selected.instructions_en, selected.instructions_fr, locale)}</p>
      <p className="mt-3 text-xs text-slate-600">{t.allowed}: {selected.allowed_extensions.join(", ")}</p>
      {selected.rubric && <div className="mt-4 rounded-lg bg-white p-4"><h4 className="text-sm font-semibold">{t.rubric}</h4><ul className="mt-2 space-y-1 text-sm text-slate-700">{selected.rubric.map((item, index) => <li key={index}>{localized(item.label_en, item.label_fr, locale)} · {item.max_points}</li>)}</ul></div>}
      {!canEdit && <div className="mt-5"><h4 className="text-sm font-semibold text-slate-900">{t.mySubmissions}</h4><div className="mt-3 space-y-3">{submissions?.map((submission) => <SubmissionCard key={submission.id} submission={submission} locale={locale} download={() => void download(submission)} />)}{submissions?.length === 0 && <p className="text-sm text-slate-600">{t.noSubmissions}</p>}</div>
        {(!submissions?.length || selected.allow_resubmission && !reviewOpen) && (!reviewOpen || selected.allow_late && !submissions?.length) && <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="mt-5 space-y-3"><label className="block text-sm font-medium">{t.file}<input key={`${selected.id}-${submissions?.length ?? 0}`} type="file" required accept={selected.allowed_extensions.join(",")} onChange={(event) => setFile(event.target.files?.[0] ?? null)} className={field} /></label><p className="text-xs text-slate-600">{t.fileLimit}</p><button type="submit" disabled={busy || !file} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? t.submitting : t.submit}</button></form>}
      </div>}
      {canEdit && <div className="mt-5"><h4 className="text-sm font-semibold text-slate-900">{t.submissions}</h4>{!reviewOpen && <p className="mt-2 text-sm text-slate-600">{t.afterDue}</p>}{reviewOpen && <div className="mt-3 space-y-4">{submissions?.map((submission) => <div key={submission.id} className="rounded-xl border border-slate-200 bg-white p-4"><SubmissionCard submission={submission} locale={locale} download={() => void download(submission)} />{submission.status === "GRADED" && <button type="button" disabled={busy} onClick={() => void returnGrade(submission)} className="mt-3 rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.returnGrade}</button>}{submission.status !== "RETURNED" && <button type="button" onClick={() => { setGradingId(submission.id); setRawScore(submission.raw_score ?? ""); setFeedbackEn(submission.feedback_en ?? ""); setFeedbackFr(submission.feedback_fr ?? ""); setRubricScores(selected.rubric?.map((_, index) => submission.rubric_scores?.[index]?.score ?? "0") ?? []); }} className="mt-3 ml-2 text-sm font-semibold text-blue-800 underline">{t.grade}</button>}{gradingId === submission.id && <form onSubmit={(event) => { event.preventDefault(); void grade(submission); }} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium">{t.raw}<input type="number" min={0} max={selected.max_score} step="0.01" required value={rawScore} onChange={(event) => setRawScore(event.target.value)} className={field} /></label>{selected.rubric?.map((item, index) => <label key={index} className="text-sm font-medium">{localized(item.label_en, item.label_fr, locale)} / {item.max_points}<input type="number" min={0} max={item.max_points} step="0.01" required value={rubricScores[index] ?? "0"} onChange={(event) => setRubricScores(rubricScores.map((score, i) => i === index ? event.target.value : score))} className={field} /></label>)}<label className="text-sm font-medium sm:col-span-2">{t.feedback}<textarea rows={3} value={feedbackEn} onChange={(event) => setFeedbackEn(event.target.value)} className={field} /></label><label className="text-sm font-medium sm:col-span-2">{t.feedbackFr}<textarea rows={3} value={feedbackFr} onChange={(event) => setFeedbackFr(event.target.value)} className={field} /></label><div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.grade}</button><button type="button" onClick={() => setGradingId(null)} className="text-sm font-semibold text-slate-700">{t.cancel}</button></div></form>}</div>)}{submissions?.length === 0 && <p className="text-sm text-slate-600">{t.noSubmissions}</p>}</div>}</div>}
    </div>}
    {canEdit && draft && <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-6 grid gap-4 rounded-xl border border-blue-200 p-5 sm:grid-cols-2">
      <h3 className="sm:col-span-2 font-display text-lg font-semibold">{editingId ? t.edit : t.add}</h3>
      <label className="text-sm font-medium">{t.titleField}<input required minLength={2} maxLength={255} value={draft.title_en} onChange={(event) => setDraft({ ...draft, title_en: event.target.value })} className={field} /></label>
      <label className="text-sm font-medium">{t.titleFr}<input maxLength={255} value={draft.title_fr ?? ""} onChange={(event) => setDraft({ ...draft, title_fr: event.target.value || null })} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t.instructions}<textarea required minLength={2} rows={4} value={draft.instructions_en} onChange={(event) => setDraft({ ...draft, instructions_en: event.target.value })} className={field} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t.instructionsFr}<textarea rows={4} value={draft.instructions_fr ?? ""} onChange={(event) => setDraft({ ...draft, instructions_fr: event.target.value || null })} className={field} /></label>
      <label className="text-sm font-medium">{t.due}<input type="datetime-local" required value={localInput(draft.due_at)} onChange={(event) => { if (event.target.value) setDraft({ ...draft, due_at: new Date(event.target.value).toISOString() }); }} className={field} /></label>
      <label className="text-sm font-medium">{t.max}<input type="number" required min="0.01" max="1000" step="0.01" value={draft.max_score} onChange={(event) => setDraft({ ...draft, max_score: event.target.value })} className={field} /></label>
      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">{t.allowed}</legend><div className="mt-2 flex flex-wrap gap-4">{extensions.map((extension) => <label key={extension} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={draft.allowed_extensions.includes(extension)} onChange={(event) => setDraft({ ...draft, allowed_extensions: event.target.checked ? [...draft.allowed_extensions, extension] : draft.allowed_extensions.filter((item) => item !== extension) })} />{extension}</label>)}</div></fieldset>
      <div className="flex flex-wrap gap-4 text-sm sm:col-span-2"><label className="flex items-center gap-2"><input type="checkbox" checked={draft.allow_late} onChange={(event) => setDraft({ ...draft, allow_late: event.target.checked })} />{t.late}</label><label className="flex items-center gap-2"><input type="checkbox" checked={draft.allow_resubmission} onChange={(event) => setDraft({ ...draft, allow_resubmission: event.target.checked })} />{t.resubmit}</label><label className="flex items-center gap-2"><input type="checkbox" checked={draft.is_published} onChange={(event) => setDraft({ ...draft, is_published: event.target.checked })} />{t.publish}</label></div>
      {draft.allow_late && <label className="text-sm font-medium">{t.penalty}<input type="number" min={0} max={100} value={draft.late_penalty_percent_per_day} onChange={(event) => setDraft({ ...draft, late_penalty_percent_per_day: Number(event.target.value) })} className={field} /></label>}
      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">{t.rubric}</legend><div className="mt-3 space-y-2">{draft.rubric?.map((item, index) => <div key={index} className="flex flex-wrap items-end gap-2"><label className="min-w-40 flex-1 text-xs">{t.criterion}<input required minLength={2} value={item.label_en} onChange={(event) => setDraft({ ...draft, rubric: draft.rubric?.map((row, i) => i === index ? { ...row, label_en: event.target.value } : row) ?? null })} className={field} /></label><label className="w-32 text-xs">{t.points}<input type="number" required min="0.01" max="1000" step="0.01" value={item.max_points} onChange={(event) => setDraft({ ...draft, rubric: draft.rubric?.map((row, i) => i === index ? { ...row, max_points: event.target.value } : row) ?? null })} className={field} /></label><button type="button" onClick={() => setDraft({ ...draft, rubric: draft.rubric?.filter((_, i) => i !== index) || null })} className="pb-2 text-xs font-semibold text-red-700">{t.remove}</button></div>)}</div><button type="button" onClick={() => setDraft({ ...draft, rubric: [...(draft.rubric ?? []), { label_en: "", label_fr: null, max_points: "1" }] })} className="mt-3 text-sm font-semibold text-blue-800 underline">{t.addCriterion}</button></fieldset>
      <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy || draft.allowed_extensions.length === 0} className="rounded-xl bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.save}</button><button type="button" onClick={() => { setDraft(null); setEditingId(undefined); }} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold">{t.cancel}</button></div>
    </form>}
  </section>;
}

function SubmissionCard({ submission, locale, download }: {
  submission: LearningSubmission; locale: Locale; download: () => void;
}) {
  const t = copy[locale];
  return <div className="text-sm text-slate-700"><p className="font-semibold text-slate-900">{submission.student_name ? `${submission.student_name} (${submission.student_number}) · ` : ""}{t.attempt} {submission.attempt_number} · {new Date(submission.submitted_at).toLocaleString(locale)} {submission.is_late ? `· ${t.lateBadge}` : ""}</p><button type="button" onClick={download} className="mt-1 text-blue-800 underline">{t.download}: {submission.file_name}</button>{submission.status === "RETURNED" && <p className="mt-2 font-semibold text-emerald-800">{t.score}: {submission.final_score} · {t.returned}</p>}{submission.feedback_en && <p className="mt-2 whitespace-pre-wrap">{localized(submission.feedback_en, submission.feedback_fr, locale)}</p>}</div>;
}
