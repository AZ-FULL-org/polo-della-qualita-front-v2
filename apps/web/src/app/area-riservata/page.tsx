import { serverSession } from "@/lib/server-auth";
import { KpiCard } from "@/components/private-area/KpiCard";

type DashboardSummary = { totalOwners: number; memberOwners: number; nonMemberOwners: number };
async function getSummary(): Promise<{ data: DashboardSummary | null; error: boolean }> {
  const session = await serverSession();
  const bearer = session && "bearer" in session && typeof session.bearer === "string" ? session.bearer : undefined;
  if (!bearer || !process.env.API_BE_INTERNAL_URL) return { data: null, error: false };
  try {
    const response = await fetch(new URL("/api-be/dashboard/summary", process.env.API_BE_INTERNAL_URL), { headers: { Authorization: `Bearer ${bearer}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (response.status === 404 || response.status === 501) return { data: null, error: false };
    if (!response.ok) return { data: null, error: true };
    const value: unknown = await response.json();
    if (!value || typeof value !== "object") return { data: null, error: true };
    const result = value as Record<string, unknown>;
    if (![result.totalOwners, result.memberOwners, result.nonMemberOwners].every(n => typeof n === "number" && Number.isFinite(n))) return { data: null, error: true };
    return { data: result as DashboardSummary, error: false };
  } catch { return { data: null, error: true }; }
}

export default async function DashboardPage() {
  const { data, error } = await getSummary();
  return <section><div className="page-heading"><p className="eyebrow">Panoramica</p><h1>Dashboard</h1><p>Riepilogo dell’area riservata.</p></div><div className="kpi-grid">
    <KpiCard title="Totale Proprietari" value={data?.totalOwners} icon="users" tone="blue" error={error} />
    <KpiCard title="Soci Membri" value={data?.memberOwners} icon="member" tone="green" error={error} />
    <KpiCard title="Non Soci" value={data?.nonMemberOwners} icon="user" tone="orange" error={error} />
  </div></section>;
}
