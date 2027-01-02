import type { PlayerTrack } from "./tracks";

export const HOME_MUSIC_KEY = "HOME_PLAYLIST";
export const STARTER_TRACKS: PlayerTrack[] = [
  ["nang-som", "Nắng sớm"],
  ["nhieu-sao", "Đêm nhiều sao"],
  ["xuan-sang", "Xuân sang"],
].map(([key, title]) => ({ id: "local:" + key, title, artist: "Amoframe", src: "/nhac-thu/" + key + ".mp3" }));

export type HomePlaylist = { enabled: boolean; ids: string[] };

export function readHomePlaylist(value?: string): HomePlaylist {
  if (value === undefined) return { enabled: true, ids: STARTER_TRACKS.map((t) => t.id) };
  try {
    const data = JSON.parse(value);
    if (typeof data?.enabled === "boolean" && Array.isArray(data.ids) && data.ids.every((id: unknown) => typeof id === "string")) {
      return { enabled: data.enabled, ids: [...new Set<string>(data.ids)] };
    }
  } catch {
    // An invalid setting should not prevent the home page from loading.
  }
  return { enabled: false, ids: [] };
}

export function randomTrack(tracks: PlayerTrack[], previous: string | null) {
  const choices = tracks.length > 1 ? tracks.filter((track) => track.id !== previous) : tracks;
  return choices[Math.floor(Math.random() * choices.length)];
}

/** Personal content owns its soundtrack, even if the author chose silence. */
export function usesSiteMusic(path: string) {
  return !/^\/(?:en\/)?(?:invite|preview|letter|book|slideshow)(?:\/|$)/.test(path)
    && !/^\/(?:en\/)?templates\/[^/]+\/(frame|cover)\/?$/.test(path);
}
