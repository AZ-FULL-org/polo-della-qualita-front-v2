import { notFound } from "next/navigation";
import { diagnosticsEnabled, signIn, signOut } from "@/auth";
import { Check } from "./check-session";

export const dynamic = "force-dynamic";

export default function AuthTest() {
  if (!diagnosticsEnabled()) notFound();
  return (
    <main className="mx-auto max-w-xl space-y-6 p-8">
      <h1 className="text-2xl">Collaudo Keycloak</h1>
      <Check />
      <form action={async () => {
        "use server";
        if (!diagnosticsEnabled()) notFound();
        await signIn("keycloak", { redirectTo: "/auth-test" });
      }}>
        <button className="underline">Accedi con Keycloak</button>
      </form>
      <form action={async () => {
        "use server";
        if (!diagnosticsEnabled()) notFound();
        await signOut({ redirectTo: "/auth-test" });
      }}>
        <button className="underline">Chiudi la sessione locale</button>
      </form>
    </main>
  );
}
