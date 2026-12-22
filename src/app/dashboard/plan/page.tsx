import type { Metadata } from "next";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getTr } from "@/lib/site-lang-server";
import { toPlanTask } from "@/lib/wedding-plan";
import { PlanBoard } from "./PlanBoard";

export const metadata: Metadata = { title: "Kế hoạch cưới · Wedding plan", robots: { index: false } };

const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Kế hoạch cưới của tài khoản: việc cần làm theo giai đoạn, có gợi ý theo phong tục cưới Việt và hạn tính từ ngày cưới.
 * Ngày cưới: User.planDate nếu đã đặt, không thì ngày của thiệp sắp tới gần nhất (hoặc thiệp mới nhất).
 */
export default async function PlanPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [rows, me, weddings] = await Promise.all([
    db.planTask.findMany({
      where: { userId: user.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, phase: true, title: true, done: true, dueOn: true, customDue: true, who: true, note: true, key: true, sortOrder: true },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { planDate: true } }),
    db.wedding.findMany({ where: { ownerId: user.id }, select: { id: true, eventDate: true, groomName: true, brideName: true }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const today = vnDay(new Date());
  const upcoming = weddings.filter((w) => vnDay(w.eventDate) >= today).sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime());
  const main = upcoming[0] ?? weddings[0] ?? null;

  return (
    <div>
      <p className="ui-eyebrow">{t("Kế hoạch cưới", "Wedding planning")}</p>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Việc cần làm trước ngày cưới", "Your wedding to-do plan")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-stone-500">
        {t(
          "Mọi việc từ lúc chọn ngày tới sau cưới, chia theo từng giai đoạn, có gợi ý và hạn làm tính sẵn theo ngày cưới. Tích xong từng việc, ai lo việc gì, còn bao lâu: thay cho bảng tính.",
          "Everything from choosing the date to after the wedding, by stage, with suggestions and due dates counted from your wedding day. Tick tasks off, assign who does what, see how long is left.",
        )}
      </p>
      <PlanBoard
        initialTasks={rows.map(toPlanTask)}
        initialPlanDate={me?.planDate ?? null}
        wedding={main ? { id: main.id, day: vnDay(main.eventDate), names: [main.groomName, main.brideName].filter(Boolean).join(" & ") } : null}
        lang={t.lang}
      />
    </div>
  );
}
