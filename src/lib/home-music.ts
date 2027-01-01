import "server-only";
import { cacheTag } from "next/cache";
import { db } from "./db";
import { HOME_MUSIC_KEY, readHomePlaylist, STARTER_TRACKS } from "./home-playlist";
import { TRACK_SRC_SELECT, trackSrc } from "./music";
import type { PlayerTrack } from "./tracks";

export async function homeSettings() {
  const row = await db.setting.findUnique({ where: { key: HOME_MUSIC_KEY } });
  return readHomePlaylist(row?.value);
}

/** Recheck ownership on reads as well as saves. Never expose a private upload. */
export async function resolveHomeTracks(ids: string[]): Promise<PlayerTrack[]> {
  const shared = ids.filter((id) => !id.startsWith("local:"));
  const rows = shared.length ? await db.track.findMany({
    where: { id: { in: shared }, weddingId: null, ownerId: null },
    select: { id: true, title: true, artist: true, ...TRACK_SRC_SELECT },
  }) : [];
  const tracks = new Map(STARTER_TRACKS.map((t) => [t.id, t]));
  for (const row of rows) {
    const src = trackSrc(row);
    if (src) tracks.set(row.id, { id: row.id, title: row.title, artist: row.artist, src });
  }
  return ids.flatMap((id) => tracks.get(id) ?? []);
}

export async function getHomeTracks() {
  "use cache";
  cacheTag(HOME_MUSIC_KEY);
  const settings = await homeSettings();
  return settings.enabled ? resolveHomeTracks(settings.ids) : [];
}
