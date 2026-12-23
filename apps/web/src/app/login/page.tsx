import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, authEnabled } from "@/auth";
import { LoginButton } from "./login-button";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const params = await searchParams;
  const allowed = ["/area-riservata", "/area-riservata/contabilita", "/area-riservata/comunicazioni", "/area-riservata/manutenzioni"];
  const destination = params.callbackUrl && allowed.includes(params.callbackUrl) ? params.callbackUrl : "/area-riservata";
  const session = authEnabled() ? await auth() : null;
  if (session?.user) redirect(destination);
  return <main className="min-h-screen flex items-center justify-center bg-[#f5f7fa] px-5 py-12 text-[#172b43]"><div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg sm:p-10"><p className="mb-8 text-lg font-bold">Polo della Qualità</p><h1 className="text-3xl font-semibold">Accesso Area Riservata</h1><p className="mt-4 text-sm text-slate-600">Accedi con il tuo account per consultare l’area riservata.</p>{params.error && <p role="alert" className="mt-5 text-sm text-red-700">{params.error === "logout" ? "Impossibile completare il logout. La sessione Keycloak potrebbe essere ancora attiva." : "Accesso non riuscito. Riprova."}</p>}<LoginButton destination={destination} /><Link href="/" className="mt-6 inline-block text-sm underline">Torna al sito pubblico</Link></div></main>;
}
