"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html><body><main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, fontFamily: "Arial, sans-serif", background: "#fafafa", color: "#1b1b1b" }}><section style={{ maxWidth: 440, textAlign: "center", background: "white", border: "1px solid #e5e7eb", borderRadius: 16, padding: 32 }}><h1>Something went wrong</h1><p>Please try again. If the problem continues, contact the college administration.</p><button onClick={reset} style={{ minHeight: 44, padding: "0 18px", border: 0, borderRadius: 8, background: "#bf2028", color: "white", fontWeight: 700, cursor: "pointer" }}>Try again</button></section></main></body></html>;
}
