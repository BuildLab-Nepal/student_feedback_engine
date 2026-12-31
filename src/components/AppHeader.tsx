"use client";

import { useRouter } from "next/navigation";
import { BRANDING } from "@/lib/branding";

export function AppHeader({ admin = false }: { admin?: boolean }) {
  const router = useRouter();
  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); }
  return <header className="app-header"><div className="brand-lockup"><div className="logo-mark small">{BRANDING.shortName}</div><div><div className="brand-name">{BRANDING.name}</div><div className="brand-subtitle">{admin ? "Feedback administration" : "Student feedback form"}</div></div></div><div className="header-actions"><span className="secure-label"><span className="status-dot" />Secure workspace</span><button className="ghost-button" onClick={logout}>Sign out</button></div></header>;
}

export default AppHeader;
