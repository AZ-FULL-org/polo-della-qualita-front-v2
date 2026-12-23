export type UserContext = { subject: string; displayName: string | null; email: string | null; groups: string[]; roles: string[]; permissions: string[] };
export const AREA_PERMISSION = "area-riservata";
export function canAccessArea(context: UserContext): boolean { return context.permissions.includes(AREA_PERMISSION); }
export function canAccessFeature(context: UserContext, permission: string): boolean { return context.permissions.includes(permission); }
export function isUserContext(value: unknown): value is UserContext {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const context = value as Record<string, unknown>;
  return typeof context.subject === "string" && context.subject.length > 0 &&
    (context.displayName === null || typeof context.displayName === "string") &&
    (context.email === null || typeof context.email === "string") &&
    [context.groups, context.roles, context.permissions].every(items => Array.isArray(items) && items.every(item => typeof item === "string"));
}
