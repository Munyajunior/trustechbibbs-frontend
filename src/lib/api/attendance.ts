import { apiList, apiRequest } from "./client";
import type { TimetableEntry } from "./course-registration";
import type { Locale } from "./types";

/** Browser storage key holding the entrance screen's device token. */
export const ENTRANCE_TOKEN_KEY = "thibbs.entranceDeviceToken";

export interface EntranceDevice {
  id: string;
  campus_id: string;
  campus_name: string;
  name: string;
  is_active: boolean;
  last_seen_at: string | null;
  created_at: string;
}

/** Returned once when a screen is paired; the token is never retrievable again. */
export interface DevicePaired {
  device: EntranceDevice;
  device_token: string;
}

export interface EntranceCode {
  code: string;
  expires_in: number;
  window_seconds: number;
  campus_name: string;
  server_time: string;
}

export interface DeviceInput {
  campus_id: string;
  name: string;
}

const auth = (token: string, locale: Locale) => ({ token, locale });

export function pairDevice(input: DeviceInput, token: string, locale: Locale) {
  return apiRequest<DevicePaired>("/attendance/devices", { ...auth(token, locale), method: "POST", body: input });
}

export function listDevices(params: { campus_id?: string }, token: string, locale: Locale) {
  return apiRequest<EntranceDevice[]>("/attendance/devices", { ...auth(token, locale), query: { campus_id: params.campus_id } });
}

export function revokeDevice(id: string, token: string, locale: Locale) {
  return apiRequest<EntranceDevice>(`/attendance/devices/${id}/revoke`, { ...auth(token, locale), method: "POST" });
}

/** Public endpoint: authenticated by the device token alone (no Authorization header). */
export function fetchEntranceCode(deviceToken: string, locale: Locale = "en", signal?: AbortSignal) {
  return apiRequest<EntranceCode>("/attendance/entrance/code", {
    locale,
    cache: "no-store",
    signal,
    headers: { "X-Device-Token": deviceToken },
  });
}

export interface PresenceInterval {
  signed_in_at: string;
  signed_out_at: string | null;
}

export interface Presence {
  id: string;
  campus_id: string;
  campus_name: string;
  presence_date: string;
  intervals: PresenceInterval[];
  late_minutes: number;
  early_leave_minutes: number;
  flags: string[];
}

/** One weekly meeting the lecturer teaches today. */
export interface LecturerMeeting {
  meeting_id: string;
  section_id: string;
  campus_id: string;
  session_type: "CM" | "TD" | "TP";
  starts_at: string;
  ends_at: string;
  course_code: string;
  course_name_en: string;
  course_name_fr: string | null;
  section_code: string;
  classroom_name: string | null;
  classroom_code: string | null;
}

export interface TodayView {
  date: string;
  presence: Presence | null;
  signed_in: boolean;
  lectures: LecturerMeeting[];
}

export type VerificationStatus = "PENDING" | "APPROVED" | "ADJUSTED" | "REJECTED";

export interface TeachingSession {
  id: string;
  session_date: string;
  section_id: string;
  meeting_id: string | null;
  course_code: string;
  course_name_en: string;
  course_name_fr: string | null;
  section_code: string;
  session_type: "CM" | "TD" | "TP";
  scheduled_start: string;
  scheduled_end: string;
  /** Decimal, serialised by the API as a string. */
  claimed_hours: string | number;
  flags: string[];
  verification_status: VerificationStatus;
}

export interface SessionQuery {
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

const own = (token: string, locale: Locale) => ({ token, locale, cache: "no-store" as const });

/** Sign in on the campus whose entrance screen shows `code`. */
export function signIn(code: string, token: string, locale: Locale) {
  return apiRequest<Presence>("/attendance/sign-in", { ...own(token, locale), method: "POST", body: { code } });
}

/** Close the open interval on the campus whose entrance screen shows `code`. */
export function signOut(code: string, token: string, locale: Locale) {
  return apiRequest<Presence>("/attendance/sign-out", { ...own(token, locale), method: "POST", body: { code } });
}

export function getToday(token: string, locale: Locale) {
  return apiRequest<TodayView>("/attendance/me/today", own(token, locale));
}

export function listMySessions(params: SessionQuery, token: string, locale: Locale) {
  return apiList<TeachingSession>("/attendance/me/sessions", {
    ...own(token, locale),
    query: { from: params.from, to: params.to, page: params.page ?? 1, per_page: params.per_page ?? 50 },
  });
}

export function getMyTimetable(token: string, locale: Locale, termId?: string) {
  return apiRequest<TimetableEntry[]>("/attendance/me/timetable", { ...own(token, locale), query: { term_id: termId } });
}
