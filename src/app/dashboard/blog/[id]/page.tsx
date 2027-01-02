import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { display } from "@/components/site/Brand";
import { aiEnabled } from "@/lib/ai";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { BlogEditor } from "../BlogEditor";
import { getTr } from "@/lib/site-lang-server";
import "@/app/blog/blog.css";

export const metadata: Metadata = { title: "Sửa bài viết · Edit post" };

export default async function EditBlogPostPage({ params }: PageProps<"/dashboard/blog/[id]">) {
  const [{ id }, user, t] = await Promise.all([params, requireUser(), getTr()]);
  const post = await db.blogPost.findUnique({
    where: { id },
    select: { id: true, authorId: true, title: true, excerpt: true, body: true, category: true, coverKey: true, status: true },
  });
  // Chỉ tác giả (hoặc admin) sửa được
  if (!post || (post.authorId !== user.id && user.role !== "ADMIN")) notFound();
  return (
    <div className="mx-auto max-w-3xl" style={{ "--bl-display": display.style.fontFamily } as CSSProperties}>
      <Link href="/dashboard/blog" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Bài viết của tôi", "My posts")}
      </Link>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Sửa bài viết", "Edit post")}</h1>
      {post.status === "PUBLISHED" && user.role !== "ADMIN" && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{t("Bài đang hiện trên Blog. Khi lưu, bài sẽ tạm ẩn và chờ duyệt lại.", "This post is live. When you save, it is hidden until it is approved again.")}</p>
      )}
      <div className="card mt-8">
        <BlogEditor
          initial={{ id: post.id, title: post.title, excerpt: post.excerpt, body: post.body, category: post.category, coverKey: post.coverKey ?? "" }}
          isAdmin={user.role === "ADMIN"} ai={await aiEnabled()}
        />
      </div>
    </div>
  );
}
