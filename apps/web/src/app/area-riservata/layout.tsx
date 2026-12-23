import { authEnabled, auth } from "@/auth";
import { redirect } from "next/navigation";
import { PrivateAreaShell } from "@/components/private-area/PrivateAreaShell";
import { serverSession } from "@/lib/server-auth";
import { canAccessArea, isUserContext } from "@/lib/user-context";

export default async function PrivateAreaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  if (!session?.user) {
    if (authEnabled()) redirect("/login?callbackUrl=%2Farea-riservata");
    return <main className="access-unavailable"><h1>Accesso all’area riservata</h1><p>L’autenticazione non è configurata in questo ambiente.</p></main>;
  }
  const privileged = await serverSession();
  const bearer = privileged && "bearer" in privileged && typeof privileged.bearer === "string" ? privileged.bearer : null;
  if (!bearer || !process.env.API_BE_INTERNAL_URL) return <main className="access-unavailable"><h1>Accesso non disponibile</h1><p>Non è stato possibile verificare le autorizzazioni.</p></main>;
  let response: Response;
  try {
    response = await fetch(new URL("/api-be/auth/me", process.env.API_BE_INTERNAL_URL), { headers: { Authorization: `Bearer ${bearer}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch { response = new Response(null, { status: 503 }); }
  if (response.status === 401) { if (authEnabled()) redirect("/login?callbackUrl=%2Farea-riservata"); return <main className="access-unavailable"><h1>Sessione scaduta</h1><p>Accedi di nuovo per continuare.</p></main>; }
  if (response.status === 403) return <main className="access-unavailable"><h1>Accesso non autorizzato</h1><p>Il tuo account non è abilitato all’area riservata.</p></main>;
  if (!response.ok) return <main className="access-unavailable"><h1>Accesso non disponibile</h1><p>Non è stato possibile verificare le autorizzazioni.</p></main>;
  let context: unknown;
  try { context = await response.json(); }
  catch { return <main className="access-unavailable"><h1>Accesso non disponibile</h1><p>Contesto utente non valido.</p></main>; }
  if (!isUserContext(context)) return <main className="access-unavailable"><h1>Accesso non disponibile</h1><p>Contratto contesto utente non valido.</p></main>;
  if (!canAccessArea(context)) return <main className="access-unavailable"><h1>Accesso non autorizzato</h1><p>Il tuo account non è abilitato all’area riservata.</p></main>;
  return <PrivateAreaShell userName={context.displayName || session.user.name || context.email || "Utente"} permissions={context.permissions}>{children}</PrivateAreaShell>;
}
