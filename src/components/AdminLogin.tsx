"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { BRANDING } from "@/lib/branding";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "admin", email, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Invalid email or password.");
      // Request a fresh server render with the session cookie set by the login API.
      window.location.replace("/adminfeedback");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again."); setLoading(false); }
  }

  return <main className="admin-auth-shell"><section className="admin-auth-card"><div className="auth-brand"><div className="logo-mark">{BRANDING.shortName}</div><div><div className="eyebrow">{BRANDING.name.toUpperCase()}</div><h1>Feedback Administration</h1></div></div><p className="auth-copy">Sign in to manage surveys, students, and reports.</p><form onSubmit={submit} className="stack-form"><label>Admin email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.edu" autoComplete="email" required /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" autoComplete="current-password" required /></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="primary-button full-width" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button></form><button className="admin-student-link" onClick={() => router.replace("/")}>Student sign in</button></section></main>;
}
