"use client";

import { resetSocket } from "@/lib/socket";

export function LogoutButton() {
  return (
    <button
      className="rounded-md px-2 py-1.5 text-muted hover:text-ink"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        resetSocket();
        window.location.assign("/");
      }}
    >
      Log out
    </button>
  );
}
