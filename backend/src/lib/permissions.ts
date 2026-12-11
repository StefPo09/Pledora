export type Role = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
export type Action =
  | "billing.manage"
  | "members.manage"
  | "org:manage"
  | "members:manage"
  | "sponsors:read"
  | "sponsors:write"
  | "project.edit"
  | "project.view";

const permissions: Record<Role, readonly Action[]> = {
  OWNER: ["billing.manage", "members.manage", "org:manage", "members:manage", "sponsors:read", "sponsors:write", "project.edit", "project.view"],
  ADMIN: ["members.manage", "project.edit", "project.view", "sponsors:read", "sponsors:write"],
  MEMBER: ["project.edit", "project.view"],
  VIEWER: ["project.view"],
};

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") { super(message); this.name = "ForbiddenError"; }
}

export function can(role: Role, action: Action): boolean {
  return permissions[role].includes(action);
}

export function assertCan(role: Role, action: Action) {
  if (!can(role, action)) throw new ForbiddenError();
}
