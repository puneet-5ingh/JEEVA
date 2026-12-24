"use client";

import Link from "next/link";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function OwnerLoginClient({
  returnTo = "/admin",
}: {
  returnTo?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to sign in.");
        return;
      }

      // Owner: second step is mandatory before any admin access.
      if (result.twoFactorRequired) {
        router.replace(`/admin/two-factor?next=${encodeURIComponent(returnTo)}`);
        return;
      }
      router.replace(returnTo);
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#EFEFEF] px-5 py-12 text-[#0A0A0A]">
      <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center">
        <Link href="/" className="mb-12 text-center font-display text-4xl tracking-[0.22em]">
          JEEVA
        </Link>

        <div className="border border-[#0A0A0A]/30 bg-[#FFFFFF] p-8 sm:p-10">
          <p className="mb-3 text-center text-xs uppercase tracking-[0.3em] text-[#0A0A0A]">
            Private access
          </p>

          <h1 className="mb-2 text-center font-display text-4xl">
            Super Admin Sign In
          </h1>

          <p className="mb-8 text-center text-sm text-[#5C5C5C]">
            Sign in to manage your JEEVA store.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="owner-email" className="mb-2 block text-xs uppercase tracking-[0.16em] text-[#333333]">
                Email address
              </label>
              <input
                id="owner-email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-4 py-3 text-sm text-[#333333] outline-none transition focus:border-[#0A0A0A]"
                placeholder="Super Admin email"
              />
            </div>

            <div>
              <label htmlFor="owner-password" className="mb-2 block text-xs uppercase tracking-[0.16em] text-[#333333]">
                Password
              </label>
              <input
                id="owner-password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={200}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-4 py-3 text-sm text-[#333333] outline-none transition focus:border-[#0A0A0A]"
                placeholder="Enter your password"
              />
            </div>

            {error && (
              <p role="alert" className="border border-alert/70 bg-alert-soft px-4 py-3 text-sm text-alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0A0A0A] px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#FFFFFF] transition hover:bg-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Enter dashboard"}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-[#8A8A8A]">
            Secure Super Admin access · JEEVA
          </p>
        </div>

        <Link href="/" className="mt-8 text-center text-xs tracking-wide text-[#5C5C5C] hover:text-[#0A0A0A]">
          Return to storefront
        </Link>
      </div>
    </main>
  );
}
