import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { syncHostaway } from "@/lib/finances/sync";

// Synchro lancée à chaque ouverture / rechargement du tableau de bord (composant AutoSync).
// Route dédiée plutôt qu'une Server Action : Next.js exécute les actions une par une
// côté navigateur, une synchro en cours bloquerait donc les autres (ajout de charge…).
export const maxDuration = 300;

/**
 * Pas de nouvelle synchro si la dernière date de moins de 30 s (double chargement, retour
 * rapide sur l'onglet). Une synchro incrémentale coûte ≈ 3 à 10 appels Hostaway et le client
 * ne dépasse jamais 12 appels / 10 s : on reste loin des limites Hostaway.
 */
const MIN_INTERVAL_MS = 30_000;
/** Attente maximale de la fin d'une synchro déjà en cours (rechargement pendant une synchro). */
const WAIT_LOCK_MS = 120_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function readState() {
  return prisma.hostawayState.findUnique({
    where: { id: "default" },
    select: { lastSyncAt: true, syncLockedUntil: true },
  });
}

type AutoSyncResponse = {
  /** true : des données fraîches sont en base, la page doit être rechargée. */
  synced: boolean;
  status?: string;
  reason?: "recent" | "waited" | "timeout";
};

export async function POST() {
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  let state = await readState();
  const isLocked = () => Boolean(state?.syncLockedUntil && state.syncLockedUntil.getTime() > Date.now());

  // Une synchro tourne déjà (lancée avant le rechargement, par le bouton ou la nuit) :
  // on attend qu'elle se termine, puis la page affiche son résultat.
  if (isLocked()) {
    const until = Date.now() + WAIT_LOCK_MS;
    while (isLocked() && Date.now() < until) {
      await sleep(1500);
      state = await readState();
    }
    return Response.json({ synced: !isLocked(), reason: isLocked() ? "timeout" : "waited" } satisfies AutoSyncResponse);
  }

  if (state?.lastSyncAt && Date.now() - state.lastSyncAt.getTime() < MIN_INTERVAL_MS) {
    return Response.json({ synced: false, reason: "recent" } satisfies AutoSyncResponse);
  }

  const r = await syncHostaway({ budgetMs: 200_000 });
  if (r.status === "error") console.error("[auto-sync hostaway]", r.message);
  return Response.json({
    synced: r.status === "ok" || r.status === "partial",
    status: r.status,
  } satisfies AutoSyncResponse);
}
