/**
 * Roles admitted to the /staff workspace. One list for the shell gate, the header account link
 * and the post-login redirect. (`lecturer` has its own portal and is deliberately absent.)
 */
export const STAFF_WORKSPACE_ROLES: readonly string[] = [
  "editor", "registrar", "department_head", "accountant", "finance_director",
  "discipline_master", "librarian", "admin", "super_admin",
];

export const hasStaffWorkspaceRole = (roles: readonly string[]) =>
  roles.some((role) => STAFF_WORKSPACE_ROLES.includes(role));

/** The lecturer portal admits the `lecturer` role (also held by staff who teach). */
export const hasLecturerPortalRole = (roles: readonly string[]) => roles.includes("lecturer");

/** Where an account lands after signing in (and what the header's account link opens). */
export function homePathForRoles(roles: readonly string[]): string {
  if (roles.includes("student")) return "/student";
  if (hasStaffWorkspaceRole(roles)) return "/staff";
  if (hasLecturerPortalRole(roles)) return "/lecturer";
  return "/admissions/status";
}
