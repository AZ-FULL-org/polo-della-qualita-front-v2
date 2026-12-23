export type UserContext = { subject: string; displayName: string | null; email: string | null; groups: string[]; roles: string[]; permissions: string[] };
export const AREA_PERMISSION = "area-riservata";
export function canAccessArea(context: UserContext): boolean { return context.permissions.includes(AREA_PERMISSION); }
export function canAccessFeature(context: UserContext, permission: string): boolean { return context.permissions.includes(permission); }
