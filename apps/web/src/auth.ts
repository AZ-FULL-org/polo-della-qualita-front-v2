import { createRemoteJWKSet, jwtVerify } from "jose";
import NextAuth, { customFetch, type NextAuthConfig } from "next-auth";
import { discoverKeycloak } from "./keycloak-discovery.cjs";
import Keycloak from "next-auth/providers/keycloak";

// Keep provider configuration server-side and require explicit opt-in.
export function authEnabled(): boolean {
  const enabled = process.env.AUTH_ENABLED ?? "false";
  if (enabled !== "true" && enabled !== "false") throw new Error("AUTH_ENABLED must be true or false");
  return enabled === "true";
}

export function diagnosticsEnabled() {
  return authEnabled() && process.env.AUTH_DIAGNOSTICS_ENABLED === "true";
}

export async function authConfig(): Promise<NextAuthConfig> {
  if (!authEnabled()) return { providers: [] };
  const issuer = process.env.KEYCLOAK_ISSUER;
  const clientId = process.env.KEYCLOAK_CLIENT_ID;
  const clientSecret = process.env.KEYCLOAK_CLIENT_SECRET;
  const secret = process.env.AUTH_SECRET;
  if (!issuer || !clientId || !clientSecret || !secret) throw new Error("Missing Keycloak or Auth.js configuration");
  const origin = process.env.AUTH_URL;
  if (!origin || new URL(origin).origin !== origin) throw new Error("AUTH_URL must be an origin");
  const url = new URL(issuer);
  const allowHttp = process.env.KEYCLOAK_ALLOW_INSECURE_HTTP === "true";
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) throw new Error("KEYCLOAK_ISSUER must use HTTPS unless HTTP is explicitly enabled");
  if (!origin.startsWith("https://") && !(allowHttp && origin.startsWith("http://"))) {
    throw new Error("AUTH_URL must use HTTPS");
  }
  const canonicalDiscovery = `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;
  const metadata = await discoverKeycloak({ issuer, discoveryUrl: process.env.KEYCLOAK_DISCOVERY_URL || canonicalDiscovery, allowHttp });
  const providerFetch: typeof fetch = async (input, init) => {
    const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (requestUrl === canonicalDiscovery) return new Response(JSON.stringify(metadata), { status: 200, headers: { "content-type": "application/json" } });
    if (![metadata.token_endpoint, metadata.userinfo_endpoint, metadata.jwks_uri].includes(requestUrl)) {
      throw new Error("Unexpected OIDC request");
    }
    const response = await fetch(input, {
      ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    // Validate the ID token before Auth.js uses its claims or calls UserInfo.
    if (requestUrl === metadata.token_endpoint && response.ok) {
      const { id_token } = await response.clone().json();
      await jwtVerify(id_token, createRemoteJWKSet(new URL(metadata.jwks_uri)), {
        issuer, audience: clientId, algorithms: ["RS256"], requiredClaims: ["sub", "exp", "iat"],
      });
    }
    return response;
  };
  return {
    secret,
    // NextAuth pins the request origin to AUTH_URL.
    trustHost: true,
    useSecureCookies: origin.startsWith("https://"),
    providers: [Keycloak({
      issuer, clientId, clientSecret, [customFetch]: providerFetch,
      checks: ["pkce", "state", "nonce"],
      idToken: false, // Also resolve the profile via UserInfo after ID token validation.
      authorization: { params: { scope: "openid profile email" } },
    })],
    session: { strategy: "jwt" },
    callbacks: {
      async jwt({ token, account, profile }) {
        if (profile) {
          token.name = typeof profile.name === "string" ? profile.name : token.name;
          token.email = typeof profile.email === "string" ? profile.email : token.email;
        }
        if (account) {
          token.idToken = account.id_token;
          token.accessToken = account.access_token;
          token.refreshToken = account.refresh_token;
          token.accessExpiresAt = account.expires_at;
        }
        if (typeof token.accessExpiresAt === "number" && Date.now() < token.accessExpiresAt * 1000) return token;
        if (typeof token.refreshToken !== "string") return null;
        try {
          const response = await fetch(metadata.token_endpoint, {
            method: "POST", redirect: "error",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, client_secret: clientSecret, refresh_token: token.refreshToken }),
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          });
          if (!response.ok) return null;
          const refreshed: unknown = await response.json();
          if (!refreshed || typeof refreshed !== "object") return null;
          const value = refreshed as Record<string, unknown>;
          if (typeof value.access_token !== "string" || typeof value.expires_in !== "number" || !Number.isFinite(value.expires_in) || value.expires_in <= 0) return null;
          token.accessToken = value.access_token;
          token.accessExpiresAt = Math.floor(Date.now() / 1000) + value.expires_in;
          if (typeof value.refresh_token === "string") token.refreshToken = value.refresh_token;
          return token;
        } catch { return null; }
      },
    },
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
