/**
 * Nhạc ngày cưới (/dashboard/[id]/music): gợi ý bài hát cho từng phần của đám cưới và danh sách cặp đôi đã chọn.
 * Luật thuần, dùng chung cho server action và giao diện. Kho bài hát nằm riêng ở wedding-songs-data.ts (chỉ server đọc).
 * Site chỉ ghi tên bài và dẫn sang YouTube để nghe thử, không lưu file nhạc có bản quyền.
 * Khóa phần, khóa gu nhạc và mã bài được lưu trong Wedding.musicPlan: chỉ thêm, không đổi tên.
 */

type L = { vi: string; en: string };

/** Gu nhạc cặp đôi chọn */
export const SONG_STYLES = {
  tre: { vi: "Nhạc trẻ Việt", en: "Modern Vietnamese" },
  que: { vi: "Trữ tình, dân ca", en: "Vietnamese folk & bolero" },
  quocte: { vi: "Nhạc quốc tế", en: "International" },
  khongloi: { vi: "Không lời", en: "Instrumental" },
} as const satisfies Record<string, L>;
export type SongStyle = keyof typeof SONG_STYLES;
export const STYLE_KEYS = Object.keys(SONG_STYLES) as SongStyle[];

/** Các phần của đám cưới theo thứ tự diễn ra. `count`: số bài gợi ý sẵn */
export const SONG_MOMENTS = {
  giatien: { vi: "Lễ gia tiên, rước dâu", en: "Family ceremony & pickup", count: 4, tip: { vi: "Phát ở nhà hai bên và trên xe hoa. Mở nhỏ khi người lớn thắp hương, phát biểu.", en: "For both homes and the car. Keep it low while the elders speak." } },
  donkhach: { vi: "Đón khách", en: "Welcoming guests", count: 8, tip: { vi: "Khoảng 45 đến 60 phút, lặp lại được. Chọn bài nhẹ để hai bạn còn chào khách.", en: "About 45 to 60 minutes, fine to loop. Soft songs, so you can still talk." } },
  leduong: { vi: "Vào lễ đường", en: "Walking down the aisle", count: 1, tip: { vi: "Một bài là đủ. Dặn âm thanh bắt đầu từ đoạn nào, vì đi chỉ mất 1 đến 2 phút.", en: "One song is enough. Tell the sound team where to start; the walk takes 1 to 2 minutes." } },
  nhan: { vi: "Trao nhẫn", en: "Exchanging rings", count: 1, tip: { vi: "Bài chậm, phát nhỏ dưới lời MC rồi lớn dần khi hai bạn đeo nhẫn xong.", en: "A slow song, low under the MC, then louder once the rings are on." } },
  banh: { vi: "Cắt bánh, rót rượu", en: "Cake & champagne", count: 2, tip: { vi: "Bài vui, sáng, có đoạn điệp khúc rõ để pháo giấy nổ đúng lúc.", en: "Bright songs with a clear chorus, good for the confetti." } },
  khaitiec: { vi: "Khai tiệc, khách dùng bữa", en: "Dinner", count: 10, tip: { vi: "Phần dài nhất. Trộn bài cho người lớn và bạn bè, âm lượng vừa để cả bàn nói chuyện.", en: "The longest part. Mix songs for elders and friends, at a volume people can talk over." } },
  songca: { vi: "Hai bạn hát hoặc khiêu vũ", en: "Your duet or first dance", count: 2, tip: { vi: "Nếu hát, tìm thêm bản karaoke và thử tông với ban nhạc trước ngày cưới.", en: "If you sing, find the karaoke version and check the key with the band first." } },
  banbe: { vi: "Quẩy cùng bạn bè", en: "Party with friends", count: 6, tip: { vi: "Để dành sau khi người lớn dùng bữa xong.", en: "Save these until the elders have finished dinner." } },
  tienkhach: { vi: "Tiễn khách", en: "Farewell", count: 3, tip: { vi: "Bài ấm, nhẹ, lúc hai bạn đứng cửa cảm ơn và chụp ảnh với khách.", en: "Warm, gentle songs while you thank guests and take photos at the door." } },
} as const satisfies Record<string, L & { count: number; tip: L }>;
export type SongMoment = keyof typeof SONG_MOMENTS;
export const MOMENT_KEYS = Object.keys(SONG_MOMENTS) as SongMoment[];

export type Song = { id: string; title: string; artist: string; style: SongStyle; moments: readonly SongMoment[] };

/** Một dòng trong danh sách: bài của kho (id) hoặc bài tự thêm / khách yêu cầu */
export type PlanSong = { id: string } | { title: string; artist: string };
export type MusicPlan = { styles: SongStyle[]; moments: Record<SongMoment, PlanSong[]> };

export const MAX_PER_MOMENT = 40;
export const SONG_TITLE_MAX = 120;
export const SONG_ARTIST_MAX = 80;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Khóa so trùng: bài tự thêm trùng tên và ca sĩ thì coi là một */
export const songKey = (s: PlanSong) => ("id" in s ? `#${s.id}` : `${s.title}|${s.artist}`.toLowerCase());

const emptyMoments = () => Object.fromEntries(MOMENT_KEYS.map((k) => [k, []])) as unknown as MusicPlan["moments"];

const readStyles = (v: unknown) => STYLE_KEYS.filter((k) => Array.isArray(v) && v.includes(k));

/** Làm sạch dữ liệu từ trình duyệt hoặc DB: bỏ phần lạ, bài không còn trong kho, bài trùng trong cùng một phần. null = chưa có danh sách */
export function readMusicPlan(raw: unknown, ids: ReadonlySet<string>): MusicPlan | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { styles, moments } = raw as { styles?: unknown; moments?: unknown };
  const src = (moments && typeof moments === "object" ? moments : {}) as Record<string, unknown>;
  const out = emptyMoments();
  for (const k of MOMENT_KEYS) {
    const list = src[k];
    if (!Array.isArray(list)) continue;
    const seen = new Set<string>();
    for (const x of list) {
      if (out[k].length >= MAX_PER_MOMENT) break;
      if (!x || typeof x !== "object") continue;
      const o = x as Record<string, unknown>;
      let song: PlanSong;
      if (typeof o.id === "string") {
        if (!ids.has(o.id)) continue;
        song = { id: o.id };
      } else {
        const title = str(o.title, SONG_TITLE_MAX);
        if (!title) continue;
        song = { title, artist: str(o.artist, SONG_ARTIST_MAX) };
      }
      if (seen.has(songKey(song))) continue;
      seen.add(songKey(song));
      out[k].push(song);
    }
  }
  return { styles: readStyles(styles), moments: out };
}

/** Bài hợp một phần theo gu, xen kẽ các gu để danh sách không dồn một kiểu; `turn` xoay vòng cho lần gợi ý sau ra bài khác */
export function songsFor(songs: readonly Song[], moment: SongMoment, styles: readonly SongStyle[], turn = 0): Song[] {
  const pools = (styles.length ? STYLE_KEYS.filter((k) => styles.includes(k)) : STYLE_KEYS)
    .map((st) => songs.filter((s) => s.style === st && s.moments.includes(moment)))
    .filter((p) => p.length);
  if (!pools.length) return [];
  const step = SONG_MOMENTS[moment].count;
  const perPool = Math.ceil(step / pools.length);
  const turned = pools.map((p) => {
    const at = (turn * perPool) % p.length;
    return [...p.slice(at), ...p.slice(0, at)];
  });
  // Phần chỉ cần một bài: lần gợi ý sau đổi cả gu
  const first = turn % turned.length;
  const order = [...turned.slice(first), ...turned.slice(0, first)];
  const out: Song[] = [];
  for (let i = 0; i < Math.max(...order.map((p) => p.length)); i++) for (const p of order) if (p[i]) out.push(p[i]);
  return out;
}

/**
 * Danh sách gợi ý cho cả ngày. Mỗi bài chỉ dùng một lần. Chia từng lượt, mỗi phần một bài (phần cần ít bài như lễ đường, trao nhẫn
 * chọn trước), nên gu ít bài vẫn rải đều, không để phần đầu lấy hết. Phần nào gu đã chọn không có bài (VD không lời lúc quẩy)
 * thì lấy từ mọi gu, không để trống.
 */
export function suggestPlan(songs: readonly Song[], styles: readonly SongStyle[], turn = 0): MusicPlan {
  const out = emptyMoments();
  const used = new Set<string>();
  const order = [...MOMENT_KEYS].sort((a, b) => SONG_MOMENTS[a].count - SONG_MOMENTS[b].count);
  const pools = new Map(order.map((k) => [k, songsFor(songs, k, styles, turn)]));
  const fill = (k: SongMoment, pool: Song[]) => {
    const s = out[k].length < SONG_MOMENTS[k].count ? pool.find((x) => !used.has(x.id)) : undefined;
    if (!s) return false;
    used.add(s.id);
    out[k].push({ id: s.id });
    return true;
  };
  for (let more = true; more; ) more = order.map((k) => fill(k, pools.get(k)!)).some(Boolean);
  for (const k of order) if (!out[k].length) for (const any = songsFor(songs, k, [], turn); fill(k, any); );
  return { styles: STYLE_KEYS.filter((k) => styles.includes(k)), moments: out };
}

/** Link nghe thử: trang tìm kiếm YouTube, không gắn video cụ thể vì video hay bị gỡ */
export const listenUrl = (title: string, artist: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${artist}`.trim())}`;

/** Bản chữ gửi MC / ban nhạc qua Zalo; bỏ phần không có bài */
export function planText(plan: MusicPlan, byId: ReadonlyMap<string, { title: string; artist: string }>, head: string, lang: "vi" | "en" = "vi") {
  const blocks = MOMENT_KEYS.flatMap((k) => {
    const lines = plan.moments[k].flatMap((s) => {
      const x = "id" in s ? byId.get(s.id) : s;
      return x ? [x.artist ? `${x.title} (${x.artist})` : x.title] : [];
    });
    return lines.length ? [`${SONG_MOMENTS[k][lang].toLocaleUpperCase(lang)}\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`] : [];
  });
  return [head, ...blocks].join("\n\n");
}
