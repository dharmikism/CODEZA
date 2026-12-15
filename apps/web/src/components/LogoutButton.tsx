"use client";

import { useRouter } from "next/navigation";
import { resetSocket } from "@/lib/socket";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      className="rounded-md px-2 py-1.5 text-muted hover:text-ink"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        resetSocket();
        router.push("/");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}
