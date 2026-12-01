import { API_BASE_URL, apiList, apiRequest, ApiError } from "./client";
import type { Locale } from "./types";

export type LibraryBook = {
  id: string;
  isbn: string | null;
  title_en: string;
  title_fr: string | null;
  author: string;
  publisher: string | null;
  publication_year: number | null;
  edition: string | null;
  category: string | null;
  language: string | null;
  shelf_location: string | null;
  description_en: string | null;
  description_fr: string | null;
  cover_image_url: string | null;
  reference_only: boolean;
  is_digital: boolean;
  total_copies: number;
  available_copies: number;
  has_digital_resource: boolean;
  has_external_resource: boolean;
};

export type LibraryCopy = {
  id: string;
  book_id: string;
  barcode: string;
  condition: "GOOD" | "WORN" | "DAMAGED" | "LOST";
  is_available: boolean;
};

export type LibraryLoan = {
  id: string;
  copy_id: string;
  borrower_id: string;
  borrower_type: "STUDENT" | "STAFF";
  borrowed_on: string;
  due_date: string;
  returned_on: string | null;
  status: string;
  renewed_count: number;
  fine_amount: string;
  fine_paid: boolean;
  barcode: string | null;
  title_en: string | null;
  title_fr: string | null;
  borrower_name: string | null;
  notes: string | null;
  copy_condition: LibraryCopy["condition"] | null;
};

export type LibraryReservation = {
  id: string;
  book_id: string;
  borrower_id: string;
  status: string;
  created_at: string;
};

export type LibraryBorrower = {
  id: string;
  display_name: string;
  email: string;
  student_id: string | null;
  borrower_type: "STUDENT" | "STAFF";
  eligible: boolean;
};

export type LibraryFinePayment = {
  id: string;
  loan_id: string;
  amount: string;
  payment_method: "CASH" | "MOBILE_MONEY" | "BANK_TRANSFER";
  reference: string | null;
  recorded_by: string;
  created_at: string;
};

export type BookDraft = Omit<LibraryBook, "id" | "total_copies" | "available_copies" | "has_digital_resource" | "has_external_resource">;

const auth = (token: string, locale: Locale) => ({ token, locale });

export const listLibraryBooks = (token: string, locale: Locale, search = "") =>
  apiList<LibraryBook>("/library/books", { ...auth(token, locale), query: { search, per_page: 100 } });
export const listLibraryLoans = (token: string, locale: Locale) =>
  apiList<LibraryLoan>("/library/loans", { ...auth(token, locale), query: { per_page: 100 } });
export const listLibraryReservations = (token: string, locale: Locale) =>
  apiList<LibraryReservation>("/library/reservations", { ...auth(token, locale), query: { per_page: 100 } });
export const searchLibraryBorrowers = (token: string, locale: Locale, search: string) =>
  apiRequest<LibraryBorrower[]>("/library/borrowers", {
    ...auth(token, locale), query: { search }, cache: "no-store",
  });
export const createLibraryBook = (token: string, locale: Locale, body: Partial<BookDraft>) =>
  apiRequest<LibraryBook>("/library/books", { ...auth(token, locale), method: "POST", body });
export const updateLibraryBook = (token: string, locale: Locale, id: string, body: Partial<BookDraft>) =>
  apiRequest<LibraryBook>(`/library/books/${id}`, { ...auth(token, locale), method: "PUT", body });
export const listLibraryCopies = (token: string, locale: Locale, bookId: string) =>
  apiRequest<LibraryCopy[]>(`/library/books/${bookId}/copies`, auth(token, locale));
export const addLibraryCopy = (token: string, locale: Locale, bookId: string, barcode: string) =>
  apiRequest<LibraryCopy>(`/library/books/${bookId}/copies`, { ...auth(token, locale), method: "POST", body: { barcode } });
export async function uploadLibraryDigital(
  token: string, locale: Locale, bookId: string, file: File,
): Promise<LibraryBook> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(`${API_BASE_URL}/library/books/${bookId}/digital`, {
    method: "PUT", body, cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale },
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new ApiError(response.status, payload.error);
  return payload.data as LibraryBook;
}
export async function downloadLibraryDigital(
  token: string, locale: Locale, bookId: string,
): Promise<Blob> {
  const response = await fetch(`${API_BASE_URL}/library/books/${bookId}/digital`, {
    cache: "no-store", headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    if (payload?.error) throw new ApiError(response.status, payload.error);
    throw new Error(`Digital resource request failed (${response.status}).`);
  }
  return response.blob();
}
export const getLibraryDigitalLink = (token: string, locale: Locale, bookId: string) =>
  apiRequest<{ url: string }>(`/library/books/${bookId}/digital-link`, {
    ...auth(token, locale), cache: "no-store",
  });
export const setLibraryDigitalLink = (
  token: string, locale: Locale, bookId: string, url: string | null, rightsConfirmed: boolean,
) => apiRequest<LibraryBook>(`/library/books/${bookId}/digital-link`, {
  ...auth(token, locale), method: "PUT", body: { url, rights_confirmed: rightsConfirmed },
});
export const updateLibraryCopyCondition = (
  token: string, locale: Locale, id: string, condition: LibraryCopy["condition"],
) => apiRequest<LibraryCopy>(`/library/copies/${id}/condition`, {
  ...auth(token, locale), method: "PATCH", body: { condition },
});
export const issueLibraryLoan = (token: string, locale: Locale, barcode: string, borrowerId: string) =>
  apiRequest<LibraryLoan>("/library/loans", { ...auth(token, locale), method: "POST", body: { barcode, borrower_id: borrowerId } });
export const returnLibraryLoan = (
  token: string, locale: Locale, id: string,
  condition: LibraryCopy["condition"] | null = null, notes: string | null = null,
) => apiRequest<LibraryLoan>(`/library/loans/${id}/return`, {
  ...auth(token, locale), method: "POST", body: { condition, notes },
});
export const recordLibraryFinePayment = (
  token: string, locale: Locale, id: string,
  payment_method: LibraryFinePayment["payment_method"], reference: string | null,
) => apiRequest<LibraryFinePayment>(`/library/loans/${id}/fine-payment`, {
  ...auth(token, locale), method: "POST", body: { payment_method, reference },
});
export const renewLibraryLoan = (token: string, locale: Locale, id: string) =>
  apiRequest<LibraryLoan>(`/library/loans/${id}/renew`, { ...auth(token, locale), method: "POST" });
export const reserveLibraryBook = (token: string, locale: Locale, bookId: string) =>
  apiRequest<LibraryReservation>(`/library/books/${bookId}/reservations`, { ...auth(token, locale), method: "POST" });
export const cancelLibraryReservation = (token: string, locale: Locale, id: string) =>
  apiRequest<LibraryReservation>(`/library/reservations/${id}/cancel`, { ...auth(token, locale), method: "POST" });
