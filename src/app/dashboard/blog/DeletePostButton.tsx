"use client";

import { useTransition } from "react";
import { deleteBlogPost } from "@/app/actions/blog";
import { useTr } from "@/components/useSiteLang";

export function DeletePostButton({ postId }: { postId: string }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(tr("Xóa hẳn bài viết này cùng bình luận? Không khôi phục được.", "Delete this post and its comments for good? This cannot be undone."))) return;
        start(() => deleteBlogPost(postId));
      }}
      className="text-sm font-semibold text-stone-500 transition hover:text-red-600 disabled:opacity-50"
    >
      {pending ? tr("Đang xóa…", "Deleting…") : tr("Xóa", "Delete")}
    </button>
  );
}
