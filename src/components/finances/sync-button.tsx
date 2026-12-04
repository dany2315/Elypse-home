"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { syncFromHostaway } from "@/app/dashboard/finances/actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

/** Intervalle de la synchro automatique (page ouverte et visible). */
const AUTO_INTERVAL_MS = 15 * 60 * 1000;
/** Fréquence à laquelle on vérifie si une synchro est due. */
const CHECK_EVERY_MS = 60 * 1000;
const STORAGE_KEY = "finances:auto-sync";

// Préférence « Auto » mémorisée dans le navigateur.
const listeners = new Set<() => void>();
function subscribeAuto(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function readAuto() {
  return localStorage.getItem(STORAGE_KEY) !== "off";
}
function writeAuto(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  listeners.forEach((cb) => cb());
}

type Props = {
  /** Date ISO de la dernière synchro réussie ou tentée (côté serveur). */
  lastSyncAt?: string | null;
};

export function SyncButton({ lastSyncAt }: Props) {
  const [pending, startTransition] = useTransition();
  const auto = useSyncExternalStore(subscribeAuto, readAuto, () => true);
  // Dernière tentative (serveur ou locale) : évite de relancer en boucle après un échec.
  const lastAttempt = useRef(0);

  const serverLast = lastSyncAt ? new Date(lastSyncAt).getTime() : 0;

  const run = useCallback((silent: boolean) => {
    lastAttempt.current = Date.now();
    startTransition(async () => {
      const res = await syncFromHostaway();
      if (res.ok) {
        if (!silent) toast.success("Données actualisées depuis Hostaway", { description: res.data });
      } else if (!silent || !res.error.includes("déjà en cours")) {
        toast.error(res.error);
      }
    });
  }, []);

  useEffect(() => {
    if (!auto || pending) return;
    const check = () => {
      if (document.hidden) return;
      if (Date.now() - Math.max(lastAttempt.current, serverLast) >= AUTO_INTERVAL_MS) run(true);
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [auto, pending, run, serverLast]);

  return (
    <div className="flex items-center gap-3">
      <Button variant="outline" size="lg" disabled={pending} onClick={() => run(false)}>
        {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        {pending ? "Actualisation…" : "Actualiser depuis Hostaway"}
      </Button>
      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
        <Switch size="sm" checked={auto} onCheckedChange={writeAuto} aria-label="Actualisation automatique" />
        Auto · 15 min
      </label>
    </div>
  );
}
