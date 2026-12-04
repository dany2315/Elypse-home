import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { syncHostaway } from "@/lib/finances/sync";

// Synchro lancée à l'ouverture du tableau de bord (composant AutoSync).
// Route dédiée plutôt qu'une Server Action : Next.js exécute les actions une par une
// côté navigateur, une synchro en cours bloquerait donc les autres (ajout de charge…).
export const maxDuration = 300;

/**
 * Pas de nouvelle synchro si la dernière date de moins de 5 minutes : une synchro
 * incrémentale coûte ≈ 3 à 10 appels Hostaway, ce rythme reste très loin des limites.
 */
const MIN_INTERVAL_MS = 5 * 60_000;

export async function POST() {
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const state = await prisma.hostawayState.findUnique({
    where: { id: "default" },
    select: { lastSyncAt: true, syncLockedUntil: true },
  });
  const now = Date.now();
  if (state?.syncLockedUntil && state.syncLockedUntil.getTime() > now) {
    return Response.json({ synced: false, reason: "locked" });
  }
  if (state?.lastSyncAt && now - state.lastSyncAt.getTime() < MIN_INTERVAL_MS) {
    return Response.json({ synced: false, reason: "recent" });
  }

  const r = await syncHostaway({ budgetMs: 200_000 });
  if (r.status === "error") console.error("[auto-sync hostaway]", r.message);
  return Response.json({ synced: r.status === "ok" || r.status === "partial", status: r.status });
}
