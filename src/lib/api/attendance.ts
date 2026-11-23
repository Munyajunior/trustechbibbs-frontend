import { apiRequest } from "./client";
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
