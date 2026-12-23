function Icon({ name }: { name: "users" | "member" | "user" }) {
  if (name === "users") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16 0v-2a4 4 0 0 0-3-3.87M14 3.13a4 4 0 0 1 0 7.75M10 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" /></svg>;
  if (name === "member") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16-9 2 2 4-4M10 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" /></svg>;
}
export function KpiCard({ title, value, icon, tone, error = false }: { title: string; value?: number; icon: "users" | "member" | "user"; tone: "blue" | "green" | "orange"; error?: boolean }) {
  return <article className={`kpi-card tone-${tone}`} aria-busy={value === undefined && !error}><div className="kpi-card-top"><span>{title}</span><span className="kpi-icon"><Icon name={icon} /></span></div>{value !== undefined ? <strong className="kpi-value">{new Intl.NumberFormat("it-IT").format(value)}</strong> : error ? <p className="kpi-message" role="status">Impossibile caricare il dato. Riprova più tardi.</p> : <p className="kpi-message" role="status">Dati non disponibili</p>}</article>;
}
