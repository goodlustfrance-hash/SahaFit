/**
 * Access control utilities for program sessions.
 * SahaFit is 100% free: every session is open to any authenticated user.
 */

export interface AccessControlContext {
  isAuthenticated: boolean;
}

export type AccessAction = "allow" | "require_auth";

/**
 * Determines what action should be taken based on user status
 */
export function getSessionAccess(context: AccessControlContext): AccessAction {
  return context.isAuthenticated ? "allow" : "require_auth";
}

/**
 * Helper to check if user can start the session
 */
export function canStartSession(context: AccessControlContext): boolean {
  return getSessionAccess(context) === "allow";
}
