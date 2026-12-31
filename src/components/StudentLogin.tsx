"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { BRANDING } from "@/lib/branding";

export default function StudentLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "student", email, password }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Invalid email or password.");
      router.replace(data.redirect);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Something went wrong. Please try again.",
      );
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="logo-mark">{BRANDING.shortName}</div>
          <div>
            <div className="eyebrow">{BRANDING.name.toUpperCase()}</div>
            <h1>Student Feedback</h1>
          </div>
        </div>
        <p className="auth-copy">
          Sign in with your college email and the feedback password provided by the college.
        </p>
        <form onSubmit={submit} className="stack-form">
          <label>
            Email address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={BRANDING.emailPlaceholder}
              autoComplete="email"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <button className="primary-button full-width" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
        <p className="auth-footnote">
          Use the email registered with the college.
          <br />
          Need help signing in? Contact {BRANDING.supportContact}.
        </p>
        <p className="build-credit">
          Built by <a href="https://github.com/basan-ta" target="_blank" rel="noreferrer">basan-ta</a>
        </p>
      </section>
    </main>
  );
}
