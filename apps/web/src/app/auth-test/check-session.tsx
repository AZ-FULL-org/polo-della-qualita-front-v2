"use client";

import { useState } from "react";

type Diagnostic = {
  session: "authenticated" | "absent";
  backend: { status: number; body: { subject: string | null; groups: string[]; clientRoles: string[]; permissions: string[] } | null } | null;
  jwtValid: boolean;
  subject: string | null;
  responseTimeMs: number | null;
  communicationError: string | null;
};

export function Check() {
  const [result, setResult] = useState<Diagnostic | null>(null);
  const [nextStatus, setNextStatus] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function check() {
    setLoading(true);
    setError(null);
    setResult(null);
    setNextStatus(null);
    try {
      const response = await fetch("/auth-test/check", { cache: "no-store" });
      setNextStatus(response.status);
      const data: unknown = await response.json();
      if (!data || typeof data !== "object") throw new Error("Risposta diagnostica non valida");
      setResult(data as Diagnostic);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Errore di comunicazione con Next.js");
    } finally {
      setLoading(false);
    }
  }

  return <section className="space-y-3">
    <button className="underline" onClick={check} disabled={loading}>
      {loading ? "Verifica in corso…" : "Verifica identità e accesso a NestJS"}
    </button>
    {nextStatus !== null && <p>HTTP Next.js: <strong>{nextStatus}</strong></p>}
    {error && <p role="alert">Errore di comunicazione con Next.js: {error}</p>}
    {result && <div className="space-y-2" role="status" aria-live="polite">
      <p>Sessione Auth.js: <strong>{result.session === "authenticated" ? "autenticata" : "assente"}</strong></p>
      <p>HTTP NestJS: <strong>{result.backend?.status ?? "nessuna risposta"}</strong></p>
      <p>Validazione JWT: <strong>{result.jwtValid ? "valido" : "non valida"}</strong></p>
      <p>Subject: <strong>{result.subject ?? "non disponibile"}</strong></p>
      <p>Groups: <strong>{result.backend?.body?.groups.join(", ") || "nessuno"}</strong></p>
      <p>Client roles: <strong>{result.backend?.body?.clientRoles.join(", ") || "nessuno"}</strong></p>
      <p>Permissions: <strong>{result.backend?.body?.permissions.join(", ") || "nessuno"}</strong></p>
      <p>Tempo backend: <strong>{result.responseTimeMs === null ? "non disponibile" : `${result.responseTimeMs} ms`}</strong></p>
      {result.communicationError && <p>Errore di comunicazione: {result.communicationError}</p>}
      <details>
        <summary>Corpo JSON diagnostico NestJS</summary>
        <pre className="overflow-auto rounded bg-slate-100 p-3 text-sm">{JSON.stringify(result.backend?.body, null, 2)}</pre>
      </details>
    </div>}
  </section>;
}
