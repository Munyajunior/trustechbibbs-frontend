"use client";

import { useCallback, useEffect, useState } from "react";

import { Container } from "@/components/shared/container";
import { AssignmentWorkspace } from "@/components/features/assignment-workspace";
import { QuestionBank } from "@/components/features/question-bank";
import { QuizWorkspace } from "@/components/features/quiz-workspace";
import { VirtualClasses } from "@/components/features/virtual-classes";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import {
  createLearningCourse, downloadLearningFile, listLearningCourses, listLearningFileDownloads, listLearningMaterials, listLearningSections,
  publishLearningFile, saveLearningMaterial, updateLearningCourse, uploadLearningFile,
  type LearningCourse, type LearningMaterial, type LearningMaterialInput, type LearningSection,
} from "@/lib/api/learning";
import type { Locale } from "@/lib/api/types";
import { learningVideoEmbed } from "@/lib/learning-video";
import { useAuthStore } from "@/stores/auth-store";

const copy = {
  en: {
    title: "Learning spaces", intro: "Your courses and learning materials, organized by module and topic.",
    create: "Create learning space", choose: "Choose an assigned section", empty: "No learning spaces are available yet.",
    noSections: "No assigned sections are waiting for a learning space.", materials: "Course materials",
    noMaterials: "No published materials are available yet.", add: "Add material", addFile: "Upload file", edit: "Edit material",
    save: "Save material", cancel: "Cancel", titleField: "Title (English)", titleFr: "Title (French)",
    topic: "Topic (English)", topicFr: "Topic (French)", body: "Content (English)", bodyFr: "Content (French)",
    link: "HTTPS resource link", module: "Module number", order: "Order within module",
    required: "Required reading", publish: "Publish this material", coursePublished: "Course visible to registered students",
    from: "Visible from (optional)", until: "Visible until (optional)", text: "Text", url: "Link",
    loading: "Loading learning spaces…", failed: "The learning service is unavailable. Please try again.",
    retry: "Retry", saved: "Saved.", moduleLabel: "Module", section: "Section", unpublished: "Draft", download: "Download file", downloads: "Downloads", fileLimit: "PDF, Word, PowerPoint, MP3, MP4 or ZIP, up to 50 MB.",
    studentAccess: "Sign in with your student account to view your courses.", lecturerAccess: "Sign in with your lecturer account to manage learning spaces.",
  },
  fr: {
    title: "Espaces de cours", intro: "Vos cours et supports pédagogiques, classés par module et sujet.",
    create: "Créer un espace de cours", choose: "Choisir une section attribuée", empty: "Aucun espace de cours n’est disponible pour le moment.",
    noSections: "Aucune section attribuée n’attend un espace de cours.", materials: "Supports de cours",
    noMaterials: "Aucun support publié n’est disponible pour le moment.", add: "Ajouter un support", addFile: "Téléverser un fichier", edit: "Modifier le support",
    save: "Enregistrer le support", cancel: "Annuler", titleField: "Titre (anglais)", titleFr: "Titre (français)",
    topic: "Sujet (anglais)", topicFr: "Sujet (français)", body: "Contenu (anglais)", bodyFr: "Contenu (français)",
    link: "Lien HTTPS vers la ressource", module: "Numéro du module", order: "Ordre dans le module",
    required: "Lecture obligatoire", publish: "Publier ce support", coursePublished: "Cours visible par les étudiants inscrits",
    from: "Visible à partir du (facultatif)", until: "Visible jusqu’au (facultatif)", text: "Texte", url: "Lien",
    loading: "Chargement des espaces de cours…", failed: "Le service pédagogique est indisponible. Veuillez réessayer.",
    retry: "Réessayer", saved: "Enregistré.", moduleLabel: "Module", section: "Section", unpublished: "Brouillon", download: "Télécharger le fichier", downloads: "Téléchargements", fileLimit: "PDF, Word, PowerPoint, MP3, MP4 ou ZIP, jusqu’à 50 Mo.",
    studentAccess: "Connectez-vous avec votre compte étudiant pour voir vos cours.", lecturerAccess: "Connectez-vous avec votre compte enseignant pour gérer les espaces de cours.",
  },
};

const emptyMaterial: LearningMaterialInput = {
  title_en: "", title_fr: null, body_en: null, body_fr: null, material_type: "TEXT", external_link: null,
  module_number: 1, topic_en: "", topic_fr: null, is_required: false, sort_order: 0,
  visible_from: null, visible_until: null, is_published: false,
};

function dateForInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function localized(en: string, fr: string | null, locale: Locale) { return locale === "fr" && fr ? fr : en; }

export function LearningWorkspace({ locale, mode }: { locale: Locale; mode: "lecturer" | "student" }) {
  const t = copy[locale];
  const token = useAuthStore((state) => state.accessToken);
  const roles = useAuthStore((state) => state.user?.roles) ?? [];
  const allowed = mode === "student" ? roles.includes("student") : roles.some((role) => ["lecturer", "admin", "super_admin"].includes(role));
  const canEdit = mode === "lecturer";
  const [courses, setCourses] = useState<LearningCourse[] | null>(null);
  const [sections, setSections] = useState<LearningSection[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [materials, setMaterials] = useState<LearningMaterial[] | null>(null);
  const [downloadCounts, setDownloadCounts] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState<LearningMaterialInput | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [fileForm, setFileForm] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileTitle, setFileTitle] = useState("");
  const [fileTitleFr, setFileTitleFr] = useState("");
  const [fileTopic, setFileTopic] = useState("");
  const [fileTopicFr, setFileTopicFr] = useState("");
  const [fileModule, setFileModule] = useState(1);
  const [fileVisibleFrom, setFileVisibleFrom] = useState("");
  const [fileVisibleUntil, setFileVisibleUntil] = useState("");
  const [fileRequired, setFileRequired] = useState(false);
  const [filePublished, setFilePublished] = useState(false);
  const [chosenSection, setChosenSection] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const explain = useCallback((caught: unknown) => caught instanceof ApiError ? caught.localizedMessage(locale) : t.failed, [locale, t.failed]);
  const load = useCallback(async () => {
    if (!token || !allowed) return;
    try {
      const [courseRows, sectionRows] = await Promise.all([
        listLearningCourses(token, locale),
        canEdit ? listLearningSections(token, locale) : Promise.resolve([]),
      ]);
      setCourses(courseRows); setSections(sectionRows); setError(null);
      setSelectedId((previous) => courseRows.some((course) => course.id === previous) ? previous : courseRows[0]?.id ?? null);
    } catch (caught) { setError(explain(caught)); }
  }, [token, allowed, canEdit, locale, explain]);
  useEffect(() => {
    if (!token || !allowed) return;
    let active = true;
    Promise.all([
      listLearningCourses(token, locale),
      canEdit ? listLearningSections(token, locale) : Promise.resolve([]),
    ]).then(([courseRows, sectionRows]) => {
      if (!active) return;
      setCourses(courseRows); setSections(sectionRows); setError(null);
      setSelectedId((previous) => courseRows.some((course) => course.id === previous) ? previous : courseRows[0]?.id ?? null);
    }).catch((caught) => { if (active) setError(explain(caught)); });
    return () => { active = false; };
  }, [token, allowed, canEdit, locale, explain]);
  useEffect(() => {
    if (!token || !selectedId) return;
    let active = true;
    Promise.all([
      listLearningMaterials(selectedId, token, locale),
      canEdit ? listLearningFileDownloads(selectedId, token, locale) : Promise.resolve([]),
    ])
      .then(([rows, counts]) => { if (active) { setMaterials(rows); setDownloadCounts(Object.fromEntries(counts.map((row) => [row.material_id, row.downloads]))); setError(null); } })
      .catch((caught) => { if (active) setError(explain(caught)); });
    return () => { active = false; };
  }, [token, selectedId, locale, canEdit, explain]);

  const selected = courses?.find((course) => course.id === selectedId);
  async function create() {
    if (!token || !chosenSection) return;
    setBusy(true); setError(null);
    try { const row = await createLearningCourse(chosenSection, token, locale); await load(); setSelectedId(row.id); setChosenSection(""); setNotice(t.saved); }
    catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function toggleFile(material: LearningMaterial) {
    if (!token || !selectedId) return;
    setBusy(true); setError(null);
    try {
      await publishLearningFile(selectedId, material.id, !material.is_published, token, locale);
      setMaterials(await listLearningMaterials(selectedId, token, locale));
      setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function toggleCourse() {
    if (!token || !selected) return;
    setBusy(true); setError(null);
    try { await updateLearningCourse({ ...selected, is_published: !selected.is_published }, token, locale); await load(); setNotice(t.saved); }
    catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!token || !selectedId || !draft) return;
    setBusy(true); setError(null);
    try {
      await saveLearningMaterial(selectedId, draft, token, locale, editingId);
      setMaterials(await listLearningMaterials(selectedId, token, locale));
      setDraft(null); setEditingId(undefined); setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function uploadFile() {
    if (!token || !selectedId || !file) return;
    if (file.size > 50 * 1024 * 1024) { setError(t.fileLimit); return; }
    setBusy(true); setError(null);
    try {
      await uploadLearningFile(selectedId, file, {
        title_en: fileTitle, title_fr: fileTitleFr || null,
        topic_en: fileTopic, topic_fr: fileTopicFr || null, module_number: fileModule,
        is_required: fileRequired, is_published: filePublished,
        visible_from: fileVisibleFrom ? new Date(fileVisibleFrom).toISOString() : null,
        visible_until: fileVisibleUntil ? new Date(fileVisibleUntil).toISOString() : null,
      }, token, locale);
      setMaterials(await listLearningMaterials(selectedId, token, locale));
      setFileForm(false); setFile(null); setFileTitle(""); setFileTitleFr("");
      setFileTopic(""); setFileTopicFr(""); setFileVisibleFrom(""); setFileVisibleUntil(""); setNotice(t.saved);
    } catch (caught) { setError(explain(caught)); }
    finally { setBusy(false); }
  }
  async function download(material: LearningMaterial) {
    if (!token || !selectedId) return;
    try {
      const blob = await downloadLearningFile(selectedId, material.id, token, locale);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = material.file_name ?? "course-file";
      document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (canEdit) {
        const counts = await listLearningFileDownloads(selectedId, token, locale);
        setDownloadCounts(Object.fromEntries(counts.map((row) => [row.material_id, row.downloads])));
      }
    } catch (caught) { setError(explain(caught)); }
  }
  function edit(material: LearningMaterial) {
    setDraft({
      title_en: material.title_en, title_fr: material.title_fr, body_en: material.body_en, body_fr: material.body_fr,
      material_type: material.material_type === "LINK" ? "LINK" : "TEXT", external_link: material.external_link, module_number: material.module_number,
      topic_en: material.topic_en, topic_fr: material.topic_fr, is_required: material.is_required,
      sort_order: material.sort_order, visible_from: material.visible_from, visible_until: material.visible_until,
      is_published: material.is_published,
    });
    setEditingId(material.id);
  }
  const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200";

  if (!token || !allowed) return <Container className="py-16"><p className="rounded-2xl bg-white p-8 text-slate-700">{mode === "student" ? t.studentAccess : t.lecturerAccess} <Link href="/login" className="font-semibold text-blue-800 underline">{locale === "fr" ? "Connexion" : "Sign in"}</Link></p></Container>;
  return <section className={canEdit ? "" : "mx-auto max-w-6xl px-4 py-10 sm:px-6"}>
    <div className="rounded-3xl bg-gradient-to-br from-[#071a58] via-[#0a318d] to-[#1456c9] p-7 text-white shadow-xl sm:p-10">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300">GLOTECH · {locale === "fr" ? "Formation" : "Learning"}</p>
      <h1 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">{t.title}</h1>
      <p className="mt-2 max-w-2xl text-blue-100">{t.intro}</p>
    </div>
    {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error} <button type="button" onClick={() => void load()} className="ml-3 font-semibold underline">{t.retry}</button></div>}
    {notice && <p role="status" className="mt-4 text-sm font-medium text-emerald-700">{notice}</p>}
    {canEdit && <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-semibold text-slate-900">{t.create}</h2>
      <div className="mt-3 flex flex-wrap gap-3">
        <select aria-label={t.choose} value={chosenSection} onChange={(event) => setChosenSection(event.target.value)} className={`${field} max-w-xl`}>
          <option value="">{sections.length ? t.choose : t.noSections}</option>
          {sections.map((section) => <option key={section.section_id} value={section.section_id}>{section.course_code} · {localized(section.course_name_en, section.course_name_fr, locale)} · {section.academic_year} / {section.semester} · {section.section_code}</option>)}
        </select>
        <button type="button" disabled={busy || !chosenSection} onClick={() => void create()} className="rounded-xl bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.create}</button>
      </div>
    </div>}
    <div className="mt-7 grid gap-6 lg:grid-cols-[15rem_1fr]">
      <nav aria-label={t.title} className="space-y-2">
        {courses === null && !error && <p role="status" className="text-sm text-slate-600">{t.loading}</p>}
        {courses?.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-600">{t.empty}</p>}
        {courses?.map((course) => <button key={course.id} type="button" onClick={() => { setSelectedId(course.id); setDraft(null); }} aria-current={selectedId === course.id ? "page" : undefined} className={`w-full rounded-2xl border p-4 text-left shadow-sm ${selectedId === course.id ? "border-blue-700 bg-blue-50" : "border-slate-200 bg-white hover:border-blue-300"}`}>
          <span className="block text-xs font-bold uppercase tracking-widest text-blue-800">{course.course_code} · {course.academic_year}</span>
          <span className="mt-1 block font-semibold text-slate-900">{localized(course.title_en, course.title_fr, locale)}</span>
          <span className="mt-1 block text-xs text-slate-600">{t.section} {course.section_code} · {course.semester}</span>
        </button>)}
      </nav>
      {selected && <div className="min-w-0 space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-800">{selected.course_code} · {selected.academic_year}</p><h2 className="mt-1 font-display text-2xl font-semibold text-slate-900">{localized(selected.title_en, selected.title_fr, locale)}</h2><p className="mt-2 text-sm text-slate-600">{localized(selected.description_en ?? "", selected.description_fr, locale)}</p></div>
            {canEdit && <label className="flex items-center gap-2 text-sm font-medium text-slate-800"><input type="checkbox" checked={selected.is_published} disabled={busy} onChange={() => void toggleCourse()} />{t.coursePublished}</label>}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold text-slate-900">{t.materials}</h2>{canEdit && !draft && !fileForm && <div className="flex gap-2"><button type="button" onClick={() => { setDraft({ ...emptyMaterial }); setEditingId(undefined); }} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white">{t.add}</button><button type="button" onClick={() => setFileForm(true)} className="rounded-xl border border-blue-700 px-4 py-2 text-sm font-semibold text-blue-800">{t.addFile}</button></div>}</div>
          {materials?.filter((material) => material.course_id === selectedId).length === 0 && <p className="mt-5 text-sm text-slate-600">{t.noMaterials}</p>}
          <div className="mt-5 space-y-4">{materials?.filter((material) => material.course_id === selectedId).map((material) => <article key={material.id} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-blue-800">{t.moduleLabel} {material.module_number} · {localized(material.topic_en, material.topic_fr, locale)} {material.is_required ? `· ${t.required}` : ""}</p><h3 className="mt-1 font-semibold text-slate-900">{localized(material.title_en, material.title_fr, locale)}</h3></div>{canEdit && <div className="flex items-center gap-2">{!material.is_published && <span className="text-xs text-amber-700">{t.unpublished}</span>}{material.material_type === "FILE" ? <button type="button" disabled={busy} onClick={() => void toggleFile(material)} className="text-sm font-semibold text-blue-800 underline">{material.is_published ? (locale === "fr" ? "Retirer" : "Unpublish") : (locale === "fr" ? "Publier" : "Publish")}</button> : <button type="button" onClick={() => edit(material)} className="text-sm font-semibold text-blue-800 underline">{t.edit}</button>}</div>}</div>
            {material.material_type === "FILE" ? <div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" onClick={() => void download(material)} className="text-sm font-semibold text-blue-800 underline">{t.download}: {material.file_name}</button>{canEdit && <span className="text-xs text-slate-500">{t.downloads}: {downloadCounts[material.id] ?? 0}</span>}</div> : material.material_type === "LINK" && material.external_link ? <div className="mt-3 space-y-3">{learningVideoEmbed(material.external_link) && <div className="aspect-video overflow-hidden rounded-lg bg-slate-900"><iframe src={learningVideoEmbed(material.external_link)!} title={localized(material.title_en, material.title_fr, locale)} className="h-full w-full" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>}<a href={material.external_link} target="_blank" rel="noopener noreferrer" className="inline-block break-all text-sm font-medium text-blue-800 underline">{material.external_link}</a></div> : <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{localized(material.body_en ?? "", material.body_fr, locale)}</p>}
          </article>)}</div>
        </div>
        {canEdit && fileForm && <form onSubmit={(event) => { event.preventDefault(); void uploadFile(); }} className="grid gap-4 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-display text-xl font-semibold">{t.addFile}</h2>
          <label className="text-sm font-medium">{t.titleField}<input required minLength={2} maxLength={255} value={fileTitle} onChange={(event) => setFileTitle(event.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.titleFr}<input maxLength={255} value={fileTitleFr} onChange={(event) => setFileTitleFr(event.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.topic}<input required minLength={2} maxLength={255} value={fileTopic} onChange={(event) => setFileTopic(event.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.topicFr}<input maxLength={255} value={fileTopicFr} onChange={(event) => setFileTopicFr(event.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.module}<input type="number" min={1} max={100} value={fileModule} onChange={(event) => setFileModule(Number(event.target.value))} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.from}<input type="datetime-local" value={fileVisibleFrom} onChange={(event) => setFileVisibleFrom(event.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.until}<input type="datetime-local" value={fileVisibleUntil} onChange={(event) => setFileVisibleUntil(event.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium sm:col-span-2">{t.addFile}<input type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.mp3,.mp4,.zip" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className={`mt-1 ${field}`} /><span className="mt-1 block text-xs text-slate-600">{t.fileLimit}</span></label>
          <div className="flex flex-wrap gap-5 text-sm sm:col-span-2"><label className="flex items-center gap-2"><input type="checkbox" checked={fileRequired} onChange={(event) => setFileRequired(event.target.checked)} />{t.required}</label><label className="flex items-center gap-2"><input type="checkbox" checked={filePublished} onChange={(event) => setFilePublished(event.target.checked)} />{t.publish}</label></div>
          <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy || !file} className="rounded-xl bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.addFile}</button><button type="button" onClick={() => { setFileForm(false); setFile(null); }} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold">{t.cancel}</button></div>
        </form>}
        {canEdit && draft && <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="grid gap-4 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-display text-xl font-semibold">{editingId ? t.edit : t.add}</h2>
          <label className="text-sm font-medium">{t.titleField}<input required minLength={2} maxLength={255} value={draft.title_en} onChange={(event) => setDraft({ ...draft, title_en: event.target.value })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.titleFr}<input maxLength={255} value={draft.title_fr ?? ""} onChange={(event) => setDraft({ ...draft, title_fr: event.target.value || null })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.topic}<input required minLength={2} maxLength={255} value={draft.topic_en} onChange={(event) => setDraft({ ...draft, topic_en: event.target.value })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.topicFr}<input maxLength={255} value={draft.topic_fr ?? ""} onChange={(event) => setDraft({ ...draft, topic_fr: event.target.value || null })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.module}<input type="number" min={1} max={100} value={draft.module_number} onChange={(event) => setDraft({ ...draft, module_number: Number(event.target.value) })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.order}<input type="number" min={0} max={10000} value={draft.sort_order} onChange={(event) => setDraft({ ...draft, sort_order: Number(event.target.value) })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{locale === "fr" ? "Type" : "Type"}<select value={draft.material_type} onChange={(event) => setDraft({ ...draft, material_type: event.target.value as "TEXT" | "LINK" })} className={`mt-1 ${field}`}><option value="TEXT">{t.text}</option><option value="LINK">{t.url}</option></select></label>
          {draft.material_type === "LINK" ? <label className="text-sm font-medium">{t.link}<input type="url" required pattern="https://.*" value={draft.external_link ?? ""} onChange={(event) => setDraft({ ...draft, external_link: event.target.value || null })} className={`mt-1 ${field}`} /></label> : <>
            <label className="text-sm font-medium sm:col-span-2">{t.body}<textarea required={!draft.body_fr} rows={5} value={draft.body_en ?? ""} onChange={(event) => setDraft({ ...draft, body_en: event.target.value || null })} className={`mt-1 ${field}`} /></label>
            <label className="text-sm font-medium sm:col-span-2">{t.bodyFr}<textarea rows={5} value={draft.body_fr ?? ""} onChange={(event) => setDraft({ ...draft, body_fr: event.target.value || null })} className={`mt-1 ${field}`} /></label>
          </>}
          <label className="text-sm font-medium">{t.from}<input type="datetime-local" value={dateForInput(draft.visible_from)} onChange={(event) => setDraft({ ...draft, visible_from: event.target.value ? new Date(event.target.value).toISOString() : null })} className={`mt-1 ${field}`} /></label>
          <label className="text-sm font-medium">{t.until}<input type="datetime-local" value={dateForInput(draft.visible_until)} onChange={(event) => setDraft({ ...draft, visible_until: event.target.value ? new Date(event.target.value).toISOString() : null })} className={`mt-1 ${field}`} /></label>
          <div className="flex flex-wrap gap-5 text-sm sm:col-span-2"><label className="flex items-center gap-2"><input type="checkbox" checked={draft.is_required} onChange={(event) => setDraft({ ...draft, is_required: event.target.checked })} />{t.required}</label><label className="flex items-center gap-2"><input type="checkbox" checked={draft.is_published} onChange={(event) => setDraft({ ...draft, is_published: event.target.checked })} />{t.publish}</label></div>
          <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-xl bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.save}</button><button type="button" onClick={() => { setDraft(null); setEditingId(undefined); }} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold">{t.cancel}</button></div>
        </form>}
        <AssignmentWorkspace key={selected.id} courseId={selected.id} token={token} locale={locale} canEdit={canEdit} />
        {canEdit && <QuestionBank key={`questions-${selected.id}`} courseId={selected.id} token={token} locale={locale} />}
        <QuizWorkspace key={`quizzes-${selected.id}`} courseId={selected.id} token={token} locale={locale} canEdit={canEdit} />
        <VirtualClasses key={`virtual-${selected.id}`} courseId={selected.id} token={token} locale={locale} canEdit={canEdit} />
      </div>}
    </div>
  </section>;
}
