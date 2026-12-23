"use client";
import { signIn } from "next-auth/react";
import { useState } from "react";

export function LoginButton({ destination }: { destination: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  return <><button type="button" disabled={loading} className="mt-8 w-full rounded-lg bg-[#102b46] px-5 py-3 font-semibold text-white disabled:opacity-60" onClick={async () => { setLoading(true); setError(false); try { await signIn("keycloak", { redirectTo: destination }); } catch { setError(true); setLoading(false); } }}>{loading ? "Accesso in corso…" : "Accedi"}</button>{error && <p role="alert" className="mt-3 text-sm text-red-700">Impossibile avviare l’accesso. Riprova.</p>}</>;
}
