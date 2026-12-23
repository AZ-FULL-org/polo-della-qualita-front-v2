import NextAuth from "next-auth";
import { authConfig, diagnosticsEnabled } from "@/auth";
import type { NextRequest } from "next/server";

// Only this server-side wrapper receives the bearer. It is never returned to the browser.
const { auth } = NextAuth(async () => {
  const config = await authConfig();
  return {
    ...config,
    callbacks: {
      ...config.callbacks,
      session({ session, token }) {
        return { ...session, bearer: token.accessToken };
      },
    },
  };
});

const check = auth(async request => {
  const session = request.auth;
  const headers = { "Cache-Control": "private, no-store" };
  if (!session || !("bearer" in session) || typeof session.bearer !== "string") {
    return Response.json({ session: "absent", backend: null, jwtValid: false, subject: null, responseTimeMs: null, communicationError: null }, { status: 401, headers });
  }

  const started = performance.now();
  try {
    const url = new URL("/api-be/auth/me", process.env.API_BE_INTERNAL_URL);
    const result = await fetch(url, {
      headers: { Authorization: "Bearer " + session.bearer },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    const responseTimeMs = Math.round(performance.now() - started);
    let body: unknown = null;
    if (result.headers.get("content-type")?.includes("application/json")) {
      try { body = await result.json(); } catch { body = null; }
    }
    const record = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
    const safeBody = record ? {
      subject: typeof record.subject === "string" ? record.subject : null,
      groups: Array.isArray(record.groups) ? record.groups.filter((item): item is string => typeof item === "string") : [],
      clientRoles: Array.isArray(record.clientRoles) ? record.clientRoles.filter((item): item is string => typeof item === "string") : [],
      permissions: Array.isArray(record.permissions) ? record.permissions.filter((item): item is string => typeof item === "string") : [],
    } : null;
    const subject = safeBody?.subject ?? null;
    return Response.json({
      session: "authenticated",
      backend: { status: result.status, body: safeBody },
      jwtValid: result.ok && typeof subject === "string",
      subject,
      responseTimeMs,
      communicationError: result.ok && !subject ? "Risposta NestJS priva del subject diagnostico" : null,
    }, { status: result.ok && !subject ? 502 : 200, headers });
  } catch (error) {
    return Response.json({
      session: "authenticated", backend: null, jwtValid: false, subject: null,
      responseTimeMs: Math.round(performance.now() - started),
      communicationError: error instanceof Error ? error.name : "Errore di comunicazione",
    }, { status: 502, headers });
  }
});

export async function GET(request: NextRequest, context: RouteContext<"/auth-test/check">) {
  if (!diagnosticsEnabled()) return new Response(null, { status: 404 });
  // With lazy configuration Auth.js resolves the route wrapper asynchronously.
  return (await check)(request, context);
}
