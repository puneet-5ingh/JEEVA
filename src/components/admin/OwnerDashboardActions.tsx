"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function OwnerDashboardActions() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        setError("Unable to sign out. Please try again.");
        return;
      }

      router.replace("/admin/login");
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={logout}
        disabled={loading}
        className="border border-[#B99A68]/50 px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#E8D8BD] transition hover:bg-[#B99A68] hover:text-[#090909] disabled:opacity-50"
      >
        {loading ? "Signing out..." : "Sign out"}
      </button>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  );
}