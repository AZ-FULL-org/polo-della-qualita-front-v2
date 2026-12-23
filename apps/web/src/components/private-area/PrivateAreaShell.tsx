"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/app/area-riservata/logout";

const links = [
  ["/area-riservata", "Dashboard", "◫"],
  ["/area-riservata/contabilita", "Contabilità", "€"],
  ["/area-riservata/comunicazioni", "Bacheca e Comunicazioni", "▤"],
  ["/area-riservata/manutenzioni", "Fornitori e Manutenzioni", "⌂"],
] as const;

export function PrivateAreaShell({ children, userName, permissions }: Readonly<{ children: React.ReactNode; userName: string; permissions: string[] }>) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="private-shell">
    <aside className={`private-sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <Link href="/area-riservata" className="private-brand"><span className="brand-mark">P</span><span className="brand-name">Polo della Qualità</span></Link>
      <nav aria-label="Navigazione area riservata">{links.filter(([href]) => href === "/area-riservata" || permissions.includes(({ "/area-riservata/contabilita": "contabilita", "/area-riservata/comunicazioni": "comunicazioni", "/area-riservata/manutenzioni": "manutenzioni" } as Record<string, string>)[href])).map(([href, label, icon]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} title={collapsed ? label : undefined} className={`private-nav-link ${pathname === href ? "is-active" : ""}`}><span aria-hidden="true">{icon}</span><span>{label}</span></Link>)}</nav>
      <button className="sidebar-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Espandi menu" : "Comprimi menu"}>{collapsed ? "→" : "←"}</button>
    </aside>
    <div className="private-main"><header className="private-header"><span className="header-label">Area riservata</span><div className="profile-wrap"><button className="profile-button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen}><span className="profile-avatar">{userName.slice(0, 1).toUpperCase()}</span><span>{userName}</span><span aria-hidden="true">⌄</span></button>{menuOpen && <div className="profile-menu"><span className="profile-menu-name">{userName}</span><form action={logout}><button type="submit">Esci</button></form></div>}</div></header><main className="private-content">{children}</main></div>
  </div>;
}
