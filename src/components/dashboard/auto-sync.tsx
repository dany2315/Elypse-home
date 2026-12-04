"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Synchro Hostaway à chaque arrivée sur le tableau de bord (et au retour sur l'onglet / l'app).
 * Silencieuse : la page se met à jour d'elle-même une fois les données reçues.
 * Le serveur ignore l'appel si une synchro vient d'avoir lieu ou est déjà en cours.
 */
export function AutoSync() {
  const router = useRouter();
  const running = useRef(false);

  useEffect(() => {
    async function run() {
      if (running.current) return;
      running.current = true;
      try {
        const res = await fetch("/api/hostaway/auto-sync", { method: "POST" });
        if (!res.ok) return;
        const { synced } = (await res.json()) as { synced?: boolean };
        if (synced) router.refresh();
      } catch {
        // Réseau coupé : la prochaine ouverture relancera la synchro.
      } finally {
        running.current = false;
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };

    run();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  return null;
}
