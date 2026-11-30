import {
  countPendingFanartSubmissions,
  latestPendingFanartAt,
} from "@/lib/fanart-submissions-store";
import { countPendingHbdSubmissions, latestPendingHbdAt } from "@/lib/hbd-submissions-store";

export type PendingQueue = { count: number; latestAt: string | null };
export type PendingCounts = { hbd: PendingQueue; fanart: PendingQueue };

/** Work waiting in the two review queues, for the admin home page and the menu badges. */
export async function loadPendingCounts(): Promise<PendingCounts> {
  const [hbdCount, hbdLatest, fanartCount, fanartLatest] = await Promise.all([
    countPendingHbdSubmissions(),
    latestPendingHbdAt(),
    countPendingFanartSubmissions(),
    latestPendingFanartAt(),
  ]);
  return {
    hbd: { count: hbdCount, latestAt: hbdCount > 0 ? hbdLatest : null },
    fanart: { count: fanartCount, latestAt: fanartCount > 0 ? fanartLatest : null },
  };
}
