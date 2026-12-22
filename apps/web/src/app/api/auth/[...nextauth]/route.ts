import { authEnabled, handlers } from "@/auth";

export const dynamic = "force-dynamic";
export const GET: typeof handlers.GET = (...args) => authEnabled() ? handlers.GET(...args) : Promise.resolve(new Response(null, { status: 404 }));
export const POST: typeof handlers.POST = (...args) => authEnabled() ? handlers.POST(...args) : Promise.resolve(new Response(null, { status: 404 }));
