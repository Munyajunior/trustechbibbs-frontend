"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BookOpen, LibraryBig, Plus, Search, X } from "lucide-react";
import Image from "next/image";

import { ApiError } from "@/lib/api/client";
import {
  addLibraryCopy, cancelLibraryReservation, createLibraryBook, downloadLibraryDigital, issueLibraryLoan,
  listLibraryBooks, listLibraryCopies, listLibraryLoans, listLibraryReservations,
  recordLibraryFinePayment, renewLibraryLoan, reserveLibraryBook, returnLibraryLoan, updateLibraryBook,
  searchLibraryBorrowers, updateLibraryCopyCondition, uploadLibraryDigital,
  getLibraryDigitalLink, setLibraryDigitalLink,
  type BookDraft, type LibraryBook, type LibraryBorrower,
  type LibraryCopy, type LibraryLoan, type LibraryReservation,
} from "@/lib/api/library";
import { uploadCmsCover } from "@/lib/api/media";
import type { Locale } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

const emptyDraft: BookDraft = {
  isbn: null, title_en: "", title_fr: null, author: "", publisher: null,
  publication_year: null, edition: null, category: null, language: null,
  shelf_location: null, description_en: null, description_fr: null,
  cover_image_url: null, reference_only: false, is_digital: false,
};

const copy = {
  en: {
    title: "Library", intro: "Explore the catalogue and manage your reading.",
    staffIntro: "Catalogue, copies and circulation in one workspace.",
    search: "Search by title, author or ISBN", addBook: "Add title", edit: "Edit",
    save: "Save title", cancel: "Cancel", titleEn: "Title (English)", titleFr: "Title (French)",
    author: "Author", isbn: "ISBN", category: "Subject", shelf: "Shelf location",
    descriptionEn: "Description (English)", descriptionFr: "Description (French)",
    cover: "Cover image", upload: "Upload cover", reference: "Reference only",
    digital: "Digital title", copies: "Copies", available: "available", addCopy: "Add copy",
    barcode: "Copy barcode", issue: "Issue book", borrower: "Find borrower by name, email or student ID",
    chooseBorrower: "Select a borrower", ineligible: "Not eligible to borrow",
    loans: "Loans", reservations: "Reservations", due: "Due", return: "Return",
    renew: "Renew", reserve: "Reserve", cancelReservation: "Cancel reservation",
    noBooks: "No matching titles yet.", noLoans: "No loans to show.",
    noReservations: "No reservations to show.", select: "Select a title to manage its copies.",
    error: "The library service is unavailable. Please try again.", saved: "Saved.",
    status: "On loan", borrowedBy: "Borrower", condition: "Condition",
    fine: "Overdue balance", settleFine: "Record payment", paymentMethod: "Payment method",
    paymentReference: "Payment reference", paid: "Paid", cash: "Cash", mobileMoney: "Mobile money",
    bankTransfer: "Bank transfer",
    unavailable: "Unavailable",
    good: "Good", worn: "Worn", damaged: "Damaged", lost: "Lost",
    returnCondition: "Condition on return", returnNote: "Condition note",
    saveCondition: "Update copy condition",
    digitalResource: "Digital PDF or EPUB", uploadDigital: "Upload PDF or EPUB", openDigital: "Download digital book",
    externalLink: "External digital resource", saveLink: "Save resource link", removeLink: "Remove link",
    confirmRights: "I confirm the library has permission to share this resource with its members.",
    revealLink: "Request resource link", openLink: "Open resource",
  },
  fr: {
    title: "Bibliothèque", intro: "Explorez le catalogue et gérez vos lectures.",
    staffIntro: "Catalogue, exemplaires et prêts dans un seul espace.",
    search: "Rechercher par titre, auteur ou ISBN", addBook: "Ajouter un titre", edit: "Modifier",
    save: "Enregistrer le titre", cancel: "Annuler", titleEn: "Titre (anglais)", titleFr: "Titre (français)",
    author: "Auteur", isbn: "ISBN", category: "Domaine", shelf: "Emplacement",
    descriptionEn: "Description (anglais)", descriptionFr: "Description (français)",
    cover: "Image de couverture", upload: "Téléverser la couverture", reference: "Consultation sur place",
    digital: "Titre numérique", copies: "Exemplaires", available: "disponibles", addCopy: "Ajouter un exemplaire",
    barcode: "Code-barres", issue: "Prêter le livre", borrower: "Rechercher par nom, e-mail ou matricule",
    chooseBorrower: "Choisir un emprunteur", ineligible: "Emprunt non autorisé",
    loans: "Prêts", reservations: "Réservations", due: "Échéance", return: "Retourner",
    renew: "Renouveler", reserve: "Réserver", cancelReservation: "Annuler la réservation",
    noBooks: "Aucun titre correspondant.", noLoans: "Aucun prêt à afficher.",
    noReservations: "Aucune réservation à afficher.", select: "Choisissez un titre pour gérer ses exemplaires.",
    error: "Le service de bibliothèque est indisponible. Veuillez réessayer.", saved: "Enregistré.",
    status: "Emprunté", borrowedBy: "Emprunteur", condition: "État",
    fine: "Solde de retard", settleFine: "Enregistrer le paiement", paymentMethod: "Mode de paiement",
    paymentReference: "Référence de paiement", paid: "Payé", cash: "Espèces", mobileMoney: "Mobile money",
    bankTransfer: "Virement bancaire",
    unavailable: "Indisponible",
    good: "Bon", worn: "Usé", damaged: "Endommagé", lost: "Perdu",
    returnCondition: "État au retour", returnNote: "Note sur l'état",
    saveCondition: "Modifier l'état de l'exemplaire",
    digitalResource: "PDF ou EPUB numérique", uploadDigital: "Téléverser un PDF ou EPUB", openDigital: "Télécharger le livre numérique",
    externalLink: "Ressource numérique externe", saveLink: "Enregistrer le lien", removeLink: "Supprimer le lien",
    confirmRights: "Je confirme que la bibliothèque est autorisée à partager cette ressource avec ses membres.",
    revealLink: "Demander le lien", openLink: "Ouvrir la ressource",
  },
} as const;

const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const button = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#123aa5] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "inline-flex min-h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 disabled:opacity-50";

function errorText(error: unknown, locale: Locale, fallback: string) {
  return error instanceof ApiError ? error.localizedMessage(locale) : fallback;
}

export function LibraryWorkspace({ locale, staff: staffPage }: { locale: Locale; staff: boolean }) {
  const t = copy[locale];
  const token = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const staff = staffPage && !!user?.roles.some((role) => ["librarian", "admin", "super_admin"].includes(role));
  const authorized = !!token && !!user && (staffPage
    ? user.roles.some((role) => ["librarian", "admin", "super_admin", "lecturer", "registrar", "editor", "department_head", "discipline_master", "accountant", "finance_director"].includes(role))
    : user.roles.includes("student"));
  const [search, setSearch] = useState("");
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [reservations, setReservations] = useState<LibraryReservation[]>([]);
  const [copies, setCopies] = useState<LibraryCopy[]>([]);
  const [selected, setSelected] = useState<LibraryBook | null>(null);
  const [draft, setDraft] = useState<BookDraft>(emptyDraft);
  const [editing, setEditing] = useState(false);
  const [copyBarcode, setCopyBarcode] = useState("");
  const [issueBarcode, setIssueBarcode] = useState("");
  const [borrowerId, setBorrowerId] = useState("");
  const [borrowerQuery, setBorrowerQuery] = useState("");
  const [borrowerMatches, setBorrowerMatches] = useState<LibraryBorrower[]>([]);
  const [fineLoanId, setFineLoanId] = useState("");
  const [fineMethod, setFineMethod] = useState<"CASH" | "MOBILE_MONEY" | "BANK_TRANSFER">("CASH");
  const [fineReference, setFineReference] = useState("");
  const [returnLoanId, setReturnLoanId] = useState("");
  const [returnCondition, setReturnCondition] = useState<LibraryCopy["condition"]>("GOOD");
  const [returnNote, setReturnNote] = useState("");
  const [digitalLink, setDigitalLink] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [revealedLinks, setRevealedLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!authorized || !token) return;
    let current = true;
    Promise.all([
      listLibraryBooks(token, locale, search),
      listLibraryLoans(token, locale),
      listLibraryReservations(token, locale),
    ]).then(([catalog, loansResult, reservationsResult]) => {
      if (!current) return;
      setBooks(catalog.items);
      setLoans(loansResult.items);
      setReservations(reservationsResult.items);
      setError("");
    }).catch((caught) => { if (current) setError(errorText(caught, locale, t.error)); });
    return () => { current = false; };
  }, [authorized, token, locale, search, refresh, t.error]);

  useEffect(() => {
    if (!selected || !staff || !token) return;
    let current = true;
    listLibraryCopies(token, locale, selected.id)
      .then((result) => { if (current) setCopies(result); })
      .catch((caught) => { if (current) setError(errorText(caught, locale, t.error)); });
    return () => { current = false; };
  }, [selected, staff, token, locale, refresh, t.error]);

  useEffect(() => {
    if (!selected || !staff || !token) return;
    let current = true;
    if (!selected.has_external_resource) return;
    getLibraryDigitalLink(token, locale, selected.id)
      .then(({ url }) => { if (current) setDigitalLink(url); })
      .catch((caught) => { if (current) setError(errorText(caught, locale, t.error)); });
    return () => { current = false; };
  }, [selected, staff, token, locale, t.error]);

  useEffect(() => {
    if (!staff || !token || borrowerId || borrowerQuery.trim().length < 2) {
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      searchLibraryBorrowers(token, locale, borrowerQuery)
        .then((rows) => { if (current) setBorrowerMatches(rows); })
        .catch((caught) => { if (current) setError(errorText(caught, locale, t.error)); });
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [staff, token, locale, borrowerQuery, borrowerId, t.error]);

  async function act(operation: () => Promise<unknown>) {
    setBusy(true); setError(""); setMessage("");
    try { await operation(); setMessage(t.saved); setRefresh((value) => value + 1); }
    catch (caught) { setError(errorText(caught, locale, t.error)); }
    finally { setBusy(false); }
  }

  async function openDigital(bookId: string) {
    if (!token) return;
    setBusy(true); setError("");
    try {
      const blob = await downloadLibraryDigital(token, locale, bookId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `library-${bookId}.${blob.type === "application/epub+zip" ? "epub" : "pdf"}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caught) { setError(errorText(caught, locale, t.error)); }
    finally { setBusy(false); }
  }

  async function revealDigitalLink(bookId: string) {
    if (!token) return;
    setBusy(true); setError("");
    try {
      const { url } = await getLibraryDigitalLink(token, locale, bookId);
      setRevealedLinks((current) => ({ ...current, [bookId]: url }));
    } catch (caught) { setError(errorText(caught, locale, t.error)); }
    finally { setBusy(false); }
  }

  function editBook(book?: LibraryBook) {
    setSelected(book ?? null);
    setDigitalLink(""); setRightsConfirmed(false);
    setDraft(book ? {
      isbn: book.isbn, title_en: book.title_en, title_fr: book.title_fr,
      author: book.author, publisher: book.publisher, publication_year: book.publication_year,
      edition: book.edition, category: book.category, language: book.language,
      shelf_location: book.shelf_location, description_en: book.description_en,
      description_fr: book.description_fr, cover_image_url: book.cover_image_url,
      reference_only: book.reference_only, is_digital: book.is_digital,
    } : emptyDraft);
    setEditing(true);
  }

  async function saveBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await act(async () => {
      const saved = selected
        ? await updateLibraryBook(token!, locale, selected.id, draft)
        : await createLibraryBook(token!, locale, draft);
      setSelected(saved); setEditing(false);
    });
  }

  if (!authorized) return <main className="mx-auto max-w-3xl px-5 py-16 text-center"><h1 className="text-2xl font-bold text-slate-900">{t.title}</h1><p className="mt-3 text-slate-600">{locale === "fr" ? "Connectez-vous avec un compte autorisé." : "Sign in with an authorized account."}</p></main>;

  return <main className="mx-auto max-w-7xl px-5 py-10 lg:px-9">
    <div className="flex flex-wrap items-end justify-between gap-5">
      <div><p className="text-xs font-bold uppercase tracking-[.2em] text-amber-600">GLOTECH · {staffPage ? "STAFF" : "STUDENT"}</p><h1 className="mt-2 flex items-center gap-3 font-display text-3xl font-bold text-[#0c245f]"><LibraryBig className="size-8" />{t.title}</h1><p className="mt-2 text-slate-600">{staff ? t.staffIntro : t.intro}</p></div>
      {staff && <button className={button} type="button" onClick={() => editBook()}><Plus className="size-4" />{t.addBook}</button>}
    </div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}

    {editing && staff && <form onSubmit={(event) => { void saveBook(event); }} className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-blue-950/5">
      <div className="flex items-center justify-between"><h2 className="font-display text-xl font-bold text-slate-900">{selected ? t.edit : t.addBook}</h2><button type="button" aria-label={t.cancel} onClick={() => setEditing(false)}><X className="size-5" /></button></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {([ ["title_en", t.titleEn], ["title_fr", t.titleFr], ["author", t.author], ["isbn", t.isbn], ["category", t.category], ["shelf_location", t.shelf] ] as const).map(([key, label]) => <label key={key} className="text-xs font-semibold text-slate-700">{label}<input className={`${field} mt-1`} value={draft[key] ?? ""} required={key === "title_en" || key === "author"} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value || null }))} /></label>)}
        {([ ["description_en", t.descriptionEn], ["description_fr", t.descriptionFr] ] as const).map(([key, label]) => <label key={key} className="text-xs font-semibold text-slate-700">{label}<textarea className={`${field} mt-1`} value={draft[key] ?? ""} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value || null }))} rows={3} /></label>)}
        <label className="text-xs font-semibold text-slate-700">{t.cover}{user?.roles.some((role) => ["admin", "super_admin"].includes(role)) && <input className="mt-2 block w-full text-xs" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file && token) void act(async () => { const url = await uploadCmsCover(file, token, locale); setDraft((current) => ({ ...current, cover_image_url: url })); }); }} />}{draft.cover_image_url && <span className="mt-1 block truncate font-normal">{draft.cover_image_url}</span>}</label>
        <div className="flex flex-wrap gap-5 text-sm"><label><input type="checkbox" checked={draft.reference_only} onChange={(event) => setDraft((current) => ({ ...current, reference_only: event.target.checked }))} /> {t.reference}</label><label><input type="checkbox" checked={draft.is_digital} onChange={(event) => setDraft((current) => ({ ...current, is_digital: event.target.checked }))} /> {t.digital}</label></div>
      </div><div className="mt-6 flex gap-3"><button className={button} disabled={busy} type="submit">{t.save}</button><button className={secondary} type="button" onClick={() => setEditing(false)}>{t.cancel}</button></div>
    </form>}

    <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
      <section><div className="relative"><Search aria-hidden="true" className="absolute left-3 top-3 size-5 text-slate-400" /><input className={`${field} pl-10`} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} aria-label={t.search} /></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">{books.map((book) => <article key={book.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
          <div className="flex gap-4 p-5"><div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-50 to-amber-50">{book.cover_image_url ? <Image src={book.cover_image_url} alt="" width={80} height={80} className="h-full w-full object-cover" /> : <BookOpen className="size-8 text-blue-700" />}</div><div className="min-w-0"><h2 className="font-display text-lg font-bold text-slate-900">{locale === "fr" ? book.title_fr || book.title_en : book.title_en}</h2><p className="mt-1 text-sm text-slate-600">{book.author}</p><p className="mt-2 text-xs font-semibold text-blue-800">{book.available_copies}/{book.total_copies} {t.available}</p></div></div>
          <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-3">{staff ? <><button type="button" className={secondary} onClick={() => { setSelected(book); setDigitalLink(""); setRightsConfirmed(false); setEditing(false); }}>{t.copies}</button><button type="button" className={secondary} onClick={() => editBook(book)}>{t.edit}</button></> : <button type="button" className={secondary} disabled={busy || book.reference_only} onClick={() => void act(() => reserveLibraryBook(token!, locale, book.id))}>{t.reserve}</button>}{book.has_digital_resource && <button type="button" className={secondary} disabled={busy} onClick={() => void openDigital(book.id)}>{t.openDigital}</button>}{book.has_external_resource && (revealedLinks[book.id] ? <a className={secondary} href={revealedLinks[book.id]} target="_blank" rel="noopener noreferrer">{t.openLink}</a> : <button type="button" className={secondary} disabled={busy} onClick={() => void revealDigitalLink(book.id)}>{t.revealLink}</button>)}</div>
        </article>)}{!books.length && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-600">{t.noBooks}</p>}</div>
      </section>
      <aside className="space-y-6">
        {staff && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-display text-xl font-bold text-slate-900">{t.copies}</h2>
          <p className="mt-1 text-xs text-slate-500">{selected ? selected.title_en : t.select}</p>
          {selected && <>
            <label className="mt-4 block text-xs font-semibold text-slate-700">{t.digitalResource}
              <input className="mt-2 block w-full text-xs" type="file" accept="application/pdf,application/epub+zip,.pdf,.epub" disabled={busy} aria-label={t.uploadDigital} onChange={(event) => {
                const file = event.target.files?.[0];
                if (file && token) void act(async () => {
                  const updated = await uploadLibraryDigital(token, locale, selected.id, file);
                  setSelected(updated);
                });
                event.target.value = "";
              }} />
            </label>
            <div className="mt-4 rounded-xl border border-slate-200 p-3">
              <label className="block text-xs font-semibold text-slate-700">{t.externalLink}<input className={`${field} mt-2`} type="url" value={digitalLink} placeholder="https://" onChange={(event) => { setDigitalLink(event.target.value); setRightsConfirmed(false); }} /></label>
              <label className="mt-3 flex items-start gap-2 text-xs text-slate-700"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} />{t.confirmRights}</label>
              <div className="mt-3 flex gap-2"><button className={secondary} disabled={busy || !digitalLink.trim() || !rightsConfirmed} type="button" onClick={() => void act(async () => { const updated = await setLibraryDigitalLink(token!, locale, selected.id, digitalLink.trim(), rightsConfirmed); setSelected(updated); })}>{t.saveLink}</button>{selected.has_external_resource && <button className={secondary} disabled={busy} type="button" onClick={() => void act(async () => { const updated = await setLibraryDigitalLink(token!, locale, selected.id, null, false); setDigitalLink(""); setSelected(updated); })}>{t.removeLink}</button>}</div>
            </div>
            <ul className="mt-4 space-y-2 text-sm">{copies.map((item) => <li key={item.id} className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="font-semibold text-slate-800">{item.barcode}</p>
              <p className="mt-1 text-xs text-slate-500">{t.condition}: {item.condition} · {item.is_available ? t.available : t.unavailable}</p>
              <label className="mt-2 flex items-center gap-2 text-xs text-slate-700">{t.saveCondition}
                <select className={`${field} max-w-40`} value={item.condition} disabled={busy} onChange={(event) => void act(() => updateLibraryCopyCondition(token!, locale, item.id, event.target.value as LibraryCopy["condition"]))}>
                  <option value="GOOD">{t.good}</option><option value="WORN">{t.worn}</option>
                  <option value="DAMAGED">{t.damaged}</option><option value="LOST">{t.lost}</option>
                </select>
              </label>
            </li>)}</ul>
            <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void act(async () => { await addLibraryCopy(token!, locale, selected.id, copyBarcode); setCopyBarcode(""); }); }}><input className={field} value={copyBarcode} onChange={(event) => setCopyBarcode(event.target.value)} placeholder={t.barcode} required /><button className={button} disabled={busy} type="submit"><Plus className="size-4" /><span className="sr-only">{t.addCopy}</span></button></form>
          </>}
        </section>}
        {staff && <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={(event) => { event.preventDefault(); void act(async () => { await issueLibraryLoan(token!, locale, issueBarcode, borrowerId); setIssueBarcode(""); setBorrowerId(""); setBorrowerQuery(""); }); }}>
          <h2 className="font-display text-xl font-bold text-slate-900">{t.issue}</h2>
          <div className="mt-4 space-y-3">
            <input className={field} value={issueBarcode} onChange={(event) => setIssueBarcode(event.target.value)} placeholder={t.barcode} aria-label={t.barcode} required />
            <input className={field} value={borrowerQuery} onChange={(event) => { setBorrowerQuery(event.target.value); setBorrowerId(""); setBorrowerMatches([]); }} placeholder={t.borrower} aria-label={t.borrower} />
            {borrowerMatches.length > 0 && <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-1" role="listbox" aria-label={t.chooseBorrower}>{borrowerMatches.map((match) => <button type="button" role="option" aria-selected={borrowerId === match.id} key={match.id} disabled={!match.eligible} onClick={() => { setBorrowerId(match.id); setBorrowerQuery(`${match.display_name} · ${match.student_id ?? match.email}`); setBorrowerMatches([]); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-blue-50 disabled:opacity-50"><strong>{match.display_name}</strong><span className="ml-2 text-slate-500">{match.student_id ?? match.email}</span>{!match.eligible && <span className="ml-2 text-red-700">{t.ineligible}</span>}</button>)}</div>}
          </div>
          <button className={`${button} mt-4`} disabled={busy || !borrowerId} type="submit">{t.issue}</button>
        </form>}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-display text-xl font-bold text-slate-900">{t.loans}</h2>
          <ul className="mt-4 space-y-3">
            {loans.map((loan) => <li key={loan.id} className="rounded-xl bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-800">{locale === "fr" ? loan.title_fr || loan.title_en : loan.title_en}</p>
              <p className="mt-1 text-xs text-slate-600">{loan.barcode}{staff && loan.borrower_name ? ` · ${t.borrowedBy}: ${loan.borrower_name}` : ""}</p>
              <p className="mt-1 text-xs text-slate-600">{t.due}: {loan.due_date} · {loan.status}</p>
              {Number(loan.fine_amount) > 0 && <p className="mt-2 text-xs font-semibold text-amber-800">{t.fine}: {loan.fine_amount} XAF{loan.fine_paid ? ` · ${t.paid}` : ""}</p>}
              {loan.notes && <p className="mt-2 text-xs text-slate-600">{loan.notes}</p>}
              {staff && loan.status === "BORROWED" && <>
                {returnLoanId === loan.id ? <form className="mt-3 space-y-2" onSubmit={(event) => {
                  event.preventDefault();
                  void act(async () => {
                    await returnLibraryLoan(token!, locale, loan.id, returnCondition, returnNote.trim() || null);
                    setReturnLoanId(""); setReturnNote("");
                  });
                }}>
                  <label className="block text-xs font-semibold text-slate-700">{t.returnCondition}
                    <select className={`${field} mt-1`} value={returnCondition} onChange={(event) => setReturnCondition(event.target.value as LibraryCopy["condition"])}>
                      <option value="GOOD">{t.good}</option><option value="WORN">{t.worn}</option>
                      <option value="DAMAGED">{t.damaged}</option><option value="LOST">{t.lost}</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">{t.returnNote}
                    <textarea className={`${field} mt-1`} value={returnNote} onChange={(event) => setReturnNote(event.target.value)} maxLength={2000} required={returnCondition === "DAMAGED" || returnCondition === "LOST"} rows={2} />
                  </label>
                  <div className="flex gap-2"><button className={button} disabled={busy} type="submit">{t.return}</button><button className={secondary} type="button" onClick={() => setReturnLoanId("")}>{t.cancel}</button></div>
                </form> : <div className="mt-3 flex gap-2"><button type="button" className={secondary} disabled={busy} onClick={() => { setReturnLoanId(loan.id); setReturnCondition(loan.copy_condition ?? "GOOD"); setReturnNote(""); }}>{t.return}</button><button type="button" className={secondary} disabled={busy} onClick={() => void act(() => renewLibraryLoan(token!, locale, loan.id))}>{t.renew}</button></div>}
              </>}
              {staff && ["RETURNED", "LOST"].includes(loan.status) && Number(loan.fine_amount) > 0 && !loan.fine_paid && <>
                {fineLoanId === loan.id ? <form className="mt-3 space-y-2" onSubmit={(event) => {
                  event.preventDefault();
                  void act(async () => {
                    await recordLibraryFinePayment(token!, locale, loan.id, fineMethod, fineReference.trim() || null);
                    setFineLoanId(""); setFineReference("");
                  });
                }}>
                  <label className="block text-xs font-semibold text-slate-700">{t.paymentMethod}
                    <select className={`${field} mt-1`} value={fineMethod} onChange={(event) => setFineMethod(event.target.value as typeof fineMethod)}>
                      <option value="CASH">{t.cash}</option><option value="MOBILE_MONEY">{t.mobileMoney}</option><option value="BANK_TRANSFER">{t.bankTransfer}</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">{t.paymentReference}
                    <input className={`${field} mt-1`} value={fineReference} onChange={(event) => setFineReference(event.target.value)} required={fineMethod !== "CASH"} />
                  </label>
                  <div className="flex gap-2"><button className={button} disabled={busy} type="submit">{t.settleFine}</button><button className={secondary} type="button" onClick={() => setFineLoanId("")}>{t.cancel}</button></div>
                </form> : <button type="button" className={`${secondary} mt-3`} onClick={() => { setFineLoanId(loan.id); setFineMethod("CASH"); setFineReference(""); }}>{t.settleFine}</button>}
              </>}
            </li>)}
            {!loans.length && <li className="text-sm text-slate-500">{t.noLoans}</li>}
          </ul>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-display text-xl font-bold text-slate-900">{t.reservations}</h2><ul className="mt-4 space-y-3">{reservations.map((reservation) => <li key={reservation.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold text-slate-800">{books.find((book) => book.id === reservation.book_id)?.title_en ?? reservation.book_id}</p><p className="mt-1 text-xs text-slate-600">{reservation.status}</p>{reservation.status === "WAITING" && <button className={`${secondary} mt-2`} disabled={busy} onClick={() => void act(() => cancelLibraryReservation(token!, locale, reservation.id))}>{t.cancelReservation}</button>}</li>)}{!reservations.length && <li className="text-sm text-slate-500">{t.noReservations}</li>}</ul></section>
      </aside>
    </div>
  </main>;
}
