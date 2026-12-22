import NextAuth from "next-auth";
import { authConfig, diagnosticsEnabled } from "@/auth";
import type { NextRequest } from "next/server";

// Only this server-side wrapper gets the bearer. Its session handler is never exported.
// auth(handler) forwards rotated encrypted cookies to the browser on refresh.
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
    return new Response(null, { status: 401, headers });
  }
  try {
    const url = new URL("/api-be/auth/me", process.env.API_BE_INTERNAL_URL);
    const result = await fetch(url, {
      headers: { Authorization: "Bearer " + session.bearer },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (result.ok) {
      const { subject } = await result.json();
      if (typeof subject === "string") return Response.json({ subject }, { headers });
    }
    if ([401, 403, 404].includes(result.status)) return new Response(null, { status: result.status, headers });
  } catch {
    // Never return upstream bodies or exception details.
  }
  return new Response(null, { status: 502, headers });
});

export async function GET(request: NextRequest, context: RouteContext<"/auth-test/check">) {
  if (!diagnosticsEnabled()) return new Response(null, { status: 404 });
  // With lazy configuration Auth.js resolves the route wrapper asynchronously.
  return (await check)(request, context);
}
