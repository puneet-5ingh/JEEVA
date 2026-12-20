"use client";

// Replaces the root layout when it fails, so it cannot use the app's stylesheet.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ background: "#F8F6F1", color: "#090909", fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, fontWeight: 500 }}>JEEVA is temporarily unavailable</h1>
          <p style={{ color: "#555", marginTop: 12 }}>Please try again in a moment.</p>
          <button type="button" onClick={reset} style={{ marginTop: 24, padding: "12px 24px", background: "#090909", color: "#fff", border: 0, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
