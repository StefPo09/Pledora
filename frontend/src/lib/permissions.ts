import type { Role } from "./api";

/**
 * UI-only mirror of the backend permission matrix (backend/src/lib/permissions.ts). It decides what to SHOW;
 * the backend still authorizes every request, so a wrong answer here can only hide or show a control, never grant access.
 */
export const canManageMembers = (role: Role): boolean => role === "OWNER";
export const canEditOrganization = (role: Role): boolean => role === "OWNER";

export const ROLE_LABEL: Record<Role, string> = { OWNER: "Owner", ADMIN: "Administrator", MEMBER: "Member" };

/** Sponsors hold commercial contacts and internal notes: owners and administrators only (matches the backend). */
export const canManageSponsors = (role: Role): boolean => role === "OWNER" || role === "ADMIN";
