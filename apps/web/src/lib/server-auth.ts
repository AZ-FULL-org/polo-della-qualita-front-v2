import NextAuth from "next-auth";
import { authConfig } from "@/auth";

// Server-only Auth.js view. The bearer is consumed by server code and never serialized to the browser.
const { auth } = NextAuth(async () => {
  const config = await authConfig();
  return {
    ...config,
    callbacks: {
      ...config.callbacks,
      session({ session, token }) {
        return { ...session, bearer: token.accessToken, idToken: token.idToken };
      },
    },
  };
});

export async function serverSession() {
  return auth();
}
