"use client";

import { Check, Loader2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Phase = "idle" | "syncing" | "done" | "error";

/**
 * Synchro Hostaway à chaque ouverture ou rechargement du tableau de bord (et au retour
 * sur l'onglet / l'app). Une pastille discrète indique l'actualisation en cours ; la page
 * se met à jour d'elle-même une fois les nouvelles données en base.
 */
export function AutoSync() {
  const router = useRouter();
  const running = useRef(false);
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    async function run() {
      if (running.current) return;
      running.current = true;
      clearTimeout(hideTimer);
      setPhase("syncing");
      let next: Phase = "idle";
      try {
        const res = await fetch("/api/hostaway/auto-sync", { method: "POST", cache: "no-store" });
        if (res.ok) {
          const { synced, status, reason } = (await res.json()) as { synced?: boolean; status?: string; reason?: string };
          if (synced) {
            router.refresh();
            next = "done";
          } else if (reason === "recent") {
            // Synchro de moins de 30 s : la page affiche déjà les données à jour.
            next = "done";
          } else if (status === "error") {
            next = "error";
          }
        } else if (res.status !== 401) {
          next = "error";
        }
      } catch {
        // Page rechargée ou réseau coupé : la prochaine ouverture relancera la synchro.
      } finally {
        running.current = false;
        setPhase(next);
        if (next !== "idle") hideTimer = setTimeout(() => setPhase("idle"), next === "error" ? 6000 : 2500);
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };

    run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(hideTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  if (phase === "idle") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-full border border-white/10 bg-night/90 px-3.5 py-2 text-xs text-ivory shadow-lg backdrop-blur"
    >
      {phase === "syncing" && <Loader2 className="size-3.5 animate-spin text-gold" />}
      {phase === "done" && <Check className="size-3.5 text-gold" />}
      {phase === "error" && <TriangleAlert className="size-3.5 text-gold" />}
      {phase === "syncing" && "Actualisation Hostaway…"}
      {phase === "done" && "Données Hostaway à jour"}
      {phase === "error" && "Hostaway injoignable, données de la dernière synchro"}
    </div>
  );
}
