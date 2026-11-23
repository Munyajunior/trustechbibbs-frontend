import { ApiError } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

/**
 * The API answers 403 PASSWORD_CHANGE_REQUIRED to every route but the password change. When a portal
 * call fails that way, flag the session so the shell switches to the password-change screen.
 * Returns true when the error was that one (callers then skip their own error message).
 */
export function handlePasswordChangeRequired(caught: unknown): boolean {
  if (!(caught instanceof ApiError) || caught.code !== "PASSWORD_CHANGE_REQUIRED") return false;
  const { user, accessToken, setSession } = useAuthStore.getState();
  if (user && accessToken && !user.must_change_password) setSession({ ...user, must_change_password: true }, accessToken);
  return true;
}
