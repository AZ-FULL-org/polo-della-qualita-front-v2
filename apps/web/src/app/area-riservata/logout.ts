"use server";

import { signOut } from "@/auth";
import { serverSession } from "@/lib/server-auth";
import { discoverKeycloak } from "@/keycloak-discovery.cjs";
import { redirect } from "next/navigation";

export async function logout() {
  let destination: string;
  try {
    const session = await serverSession();
    const idToken = session && "idToken" in session && typeof session.idToken === "string" ? session.idToken : null;
    const { KEYCLOAK_ISSUER: issuer, KEYCLOAK_CLIENT_ID: clientId, AUTH_URL: origin } = process.env;
    if (!idToken || !issuer || !clientId || !origin || new URL(origin).origin !== origin) throw new Error("Missing logout configuration or ID token");
    const metadata = await discoverKeycloak({ issuer, discoveryUrl: process.env.KEYCLOAK_DISCOVERY_URL || `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`, allowHttp: process.env.KEYCLOAK_ALLOW_INSECURE_HTTP === "true" });
    const url = new URL(metadata.end_session_endpoint);
    url.searchParams.set("id_token_hint", idToken);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("post_logout_redirect_uri", new URL("/login", origin).href);
    destination = url.href;
  } catch {
    redirect("/login?error=logout");
  }
  await signOut({ redirect: false });
  redirect(destination);
}
