import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { normalizeExterior } from "@/game/data/exterior";
import { MAX_FRIENDS } from "@/game/data/levels";
import type { FriendsDTO, PlayerView, VisitAction } from "@/game/data/types";
import { vnDayKey, vnWeekKey } from "@/game/engine/rules";
import { GameError, handle, limit, readJson, requireGameUser, shortName } from "@/game/server/restaurant";

const schema = z.object({
  action: z.enum(["request", "accept", "remove"]),
  userId: z.string().min(1).max(40),
});

const PLAYER_SELECT = { id: true, userId: true, name: true, level: true, popularity: true, weekExp: true, weekKey: true, decorScore: true, exterior: true, floors: true, user: { select: { name: true } } } as const;

type Row = { id: string; userId: string; name: string; level: number; popularity: number; weekExp: number; weekKey: string | null; decorScore: number; exterior: unknown; floors: number; user: { name: string | null } };

async function friendsFor(userId: string): Promise<FriendsDTO> {
  const now = new Date();
  const week = vnWeekKey(now);
  const [out, inc] = await Promise.all([
    db.gameFriend.findMany({ where: { userId }, select: { friendId: true, status: true } }),
    db.gameFriend.findMany({ where: { friendId: userId, status: "PENDING" }, select: { userId: true } }),
  ]);
  const friendIds = out.filter((f) => f.status === "ACCEPTED").map((f) => f.friendId);
  const outgoingIds = out.filter((f) => f.status === "PENDING").map((f) => f.friendId);
  const incomingIds = inc.map((f) => f.userId).filter((id) => !friendIds.includes(id));
  const known = new Set([userId, ...friendIds, ...outgoingIds, ...incomingIds]);

  const visible = { user: { blockedAt: null } };
  const [rows, suggest, top, topPop, topDecor, logs] = await Promise.all([
    db.gameRestaurant.findMany({ where: { userId: { in: [...friendIds, ...outgoingIds, ...incomingIds] }, ...visible }, select: PLAYER_SELECT }),
    db.gameRestaurant.findMany({ where: { userId: { notIn: [...known] }, ...visible }, orderBy: { updatedAt: "desc" }, take: 12, select: PLAYER_SELECT }),
    db.gameRestaurant.findMany({ where: { weekKey: week, weekExp: { gt: 0 }, ...visible }, orderBy: [{ weekExp: "desc" }, { exp: "desc" }], take: 20, select: PLAYER_SELECT }),
    db.gameRestaurant.findMany({ where: visible, orderBy: [{ popularity: "desc" }, { exp: "desc" }], take: 20, select: PLAYER_SELECT }),
    db.gameRestaurant.findMany({ where: { decorScore: { gt: 0 }, ...visible }, orderBy: [{ decorScore: "desc" }, { exp: "desc" }], take: 20, select: PLAYER_SELECT }),
    db.gameVisitLog.findMany({ where: { visitorId: userId, dayKey: vnDayKey(now) }, select: { hostId: true, action: true } }),
  ]);
  const done = new Map<string, VisitAction[]>();
  for (const l of logs) done.set(l.hostId, [...(done.get(l.hostId) ?? []), l.action as VisitAction]);
  const view = (r: Row): PlayerView => ({
    userId: r.userId,
    restaurantId: r.id,
    name: r.name,
    owner: shortName(r.user.name),
    level: r.level,
    popularity: r.popularity,
    weekExp: r.weekKey === week ? r.weekExp : 0,
    decorScore: r.decorScore,
    exterior: normalizeExterior(r.exterior),
    floors: Math.max(1, Math.min(2, r.floors || 1)),
    doneToday: done.get(r.userId) ?? [],
  });
  const byUser = new Map(rows.map((r) => [r.userId, view(r)]));
  const list = (ids: string[]) => ids.flatMap((id) => (byUser.get(id) ? [byUser.get(id)!] : []));
  return {
    friends: list(friendIds).sort((a, b) => b.weekExp - a.weekExp),
    incoming: list(incomingIds),
    outgoing: list(outgoingIds),
    suggestions: suggest.map(view),
    leaderboard: top.map((r) => ({ ...view(r), me: r.userId === userId })),
    topPopularity: topPop.map((r) => ({ ...view(r), me: r.userId === userId })),
    topDecor: topDecor.map((r) => ({ ...view(r), me: r.userId === userId })),
  };
}

/** Bạn bè, lời mời, gợi ý quán và 3 bảng xếp hạng: EXP tuần, độ nổi tiếng, điểm thẩm mỹ */
export async function GET() {
  await connection();
  return handle(async () => {
    const user = await requireGameUser();
    limit(`friends:get:${user.id}`, 60);
    return Response.json(await friendsFor(user.id), { headers: { "Cache-Control": "private, no-store" } });
  });
}

/** Gửi lời mời (nếu người kia đã mời mình thì thành bạn luôn), chấp nhận, huỷ / từ chối / xoá bạn */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireGameUser();
    limit(`friends:${user.id}`, 30);
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new GameError("Dữ liệu không hợp lệ");
    const { action, userId: other } = parsed.data;
    if (other === user.id) throw new GameError("Không thể kết bạn với chính mình");
    const target = await db.gameRestaurant.findUnique({ where: { userId: other }, select: { user: { select: { blockedAt: true } } } });
    if (!target || target.user.blockedAt) throw new GameError("Không tìm thấy người chơi", 404);

    await db.$transaction(async (tx) => {
      const pair = { userId_friendId: { userId: user.id, friendId: other } };
      const reverse = { userId_friendId: { userId: other, friendId: user.id } };
      if (action === "remove") {
        await tx.gameFriend.deleteMany({ where: { OR: [{ userId: user.id, friendId: other }, { userId: other, friendId: user.id }] } });
        return;
      }
      const theirs = await tx.gameFriend.findUnique({ where: reverse });
      if (action === "accept" && !theirs) throw new GameError("Lời mời không còn");
      if (theirs) {
        // Họ đã mời mình → thành bạn hai chiều
        const count = await tx.gameFriend.count({ where: { userId: user.id, status: "ACCEPTED" } });
        if (count >= MAX_FRIENDS) throw new GameError(`Tối đa ${MAX_FRIENDS} bạn`);
        await tx.gameFriend.update({ where: reverse, data: { status: "ACCEPTED" } });
        await tx.gameFriend.upsert({ where: pair, create: { userId: user.id, friendId: other, status: "ACCEPTED" }, update: { status: "ACCEPTED" } });
        return;
      }
      const pending = await tx.gameFriend.count({ where: { userId: user.id, status: "PENDING" } });
      if (pending >= 30) throw new GameError("Bạn đang chờ quá nhiều lời mời");
      await tx.gameFriend.upsert({ where: pair, create: { userId: user.id, friendId: other }, update: {} });
    });
    return Response.json(await friendsFor(user.id));
  });
}
