import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { display } from "@/components/site/Brand";
import { aiEnabled } from "@/lib/ai";
import { requireUser } from "@/lib/dal";
import { BlogEditor } from "../BlogEditor";
import { getTr } from "@/lib/site-lang-server";
import "@/app/blog/blog.css";

export const metadata: Metadata = { title: "Viết bài mới · New post" };

export default async function NewBlogPostPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  return (
    <div className="mx-auto max-w-3xl" style={{ "--bl-display": display.style.fontFamily } as CSSProperties}>
      <Link href="/dashboard/blog" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Bài viết của tôi", "My posts")}
      </Link>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Viết bài mới", "New post")}</h1>
      <p className="mt-2 text-sm text-stone-500">{t("Chia sẻ thật, cụ thể, có ví dụ: những bài như vậy được nhiều người đọc nhất.", "Be honest and specific, with examples: those posts get read the most.")}</p>
      <div className="card mt-8">
        <BlogEditor initial={{ title: "", excerpt: "", body: "", category: "", coverKey: "" }} isAdmin={user.role === "ADMIN"} ai={await aiEnabled()} />
      </div>
    </div>
  );
}
