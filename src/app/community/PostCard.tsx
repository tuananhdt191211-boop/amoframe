import Link from "next/link";
import type { FeedCommentView } from "@/app/actions/community";
import { exifLine, timeAgo, topicLabel } from "@/lib/community";
import type { FeedPostData } from "@/lib/community-public";
import { ROLE_CHIP, ROLE_ICON, ROLE_LABEL, ROLE_LABEL_EN, studioProfileImageUrl } from "@/lib/studio-tags";
import { T } from "@/components/T";
import { Avatar } from "./Composer";
import { ClampText, PostInteractive } from "./FeedClient";
import { Icon } from "@/components/MenuIcon";
import { Translatable } from "@/components/Translatable";
import { translateTarget } from "@/lib/translate";

export type CardViewer = { id: string; isAdmin: boolean; name: string | null; avatar?: string | null } | null;

export function authorOf(post: FeedPostData) {
  const p = post.profile;
  return {
    name: p?.displayName || post.author.name || "Thành viên",
    avatarUrl: p ? studioProfileImageUrl(p.id, "avatar", p.avatarKey) : null,
    href: p?.isPublic ? `/studio/${p.username}` : null,
    role: post.role,
  };
}

export function titleOf(post: FeedPostData) {
  return post.title ?? (post.kind === "WORK" ? `Tác phẩm của ${authorOf(post).name}` : "Bài bàn luận");
}

export function PostHeader({ post }: { post: FeedPostData }) {
  const a = authorOf(post);
  const name = <span className="font-semibold text-stone-900">{a.name}</span>;
  return (
    <div className="flex items-center gap-3">
      {a.href ? (
        <Link href={a.href} className="shrink-0">
          <Avatar name={a.name} url={a.avatarUrl} />
        </Link>
      ) : (
        <Avatar name={a.name} url={a.avatarUrl} />
      )}
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[15px]">
          {a.href ? (
            <Link href={a.href} className="hover:underline">
              {name}
            </Link>
          ) : (
            name
          )}
          {a.role && (
            <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ROLE_CHIP[a.role]}`}>
              <Icon name={ROLE_ICON[a.role]} /> <T vi={ROLE_LABEL[a.role]} en={ROLE_LABEL_EN[a.role]} />
            </span>
          )}
        </p>
        <p className="mt-0.5 text-xs text-stone-500">
          <Link href={`/community/${post.id}`} className="hover:underline">
            <time dateTime={post.createdAt.toISOString()} suppressHydrationWarning>
              <T vi={timeAgo(post.createdAt)} en={timeAgo(post.createdAt, "en")} />
            </time>
          </Link>
          {post.editedAt && (
            <span title={`Sửa lúc ${post.editedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`}> · <T vi="đã sửa" en="edited" /></span>
          )}
          {post.kind === "DISCUSSION" && post.topic && (
            <>
              {" · "}
              <Link href={`/community?tab=ban-luan&chu-de=${post.topic}`} className="font-semibold text-rose-600 hover:underline">
                <T vi={topicLabel(post.topic)} en={topicLabel(post.topic, "en")} />
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/**
 * Thẻ bài kiểu Facebook: đầu bài, chữ, lưới ảnh (popup xem ảnh), thích / chia sẻ và bình luận ngay dưới bài.
 * Dùng cho cả bảng tin và trang một bài (detail: chữ không thu gọn).
 */
export function PostCard({
  post,
  liked,
  viewer,
  comments,
  moderator,
  detail = false,
  trend,
}: {
  post: FeedPostData;
  liked: boolean;
  viewer: CardViewer;
  comments: FeedCommentView[];
  moderator: boolean;
  detail?: boolean;
  /** Thứ hạng tuần (top 3) và lượt thích trong 7 ngày, từ getCommunityWeekly */
  trend?: { rank?: number; weekLikes?: number };
}) {
  const isWork = post.kind === "WORK";
  const owner = !!viewer && viewer.id === post.authorId;
  const header = <PostHeader post={post} />;
  const TitleTag = detail ? "h1" : "h2";

  return (
    <article className={`cd-card overflow-hidden ${detail ? "" : "cd-rise"}`}>
      <div className="px-4 pt-4 sm:px-5">
        {header}
        {(trend?.rank || !!trend?.weekLikes) && (
          <p className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
            {trend.rank && (
              <span className="rounded-full bg-rose-600 px-2.5 py-1 text-white shadow-sm">
                <Icon name="trend" /> #{trend.rank} <T vi="nổi bật tuần" en="this week" />
              </span>
            )}
            {!!trend.weekLikes && <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-600"><Icon name="heart" className="fill-current" /> +{trend.weekLikes} <T vi="tuần này" en="this week" /></span>}
          </p>
        )}
        {post.title || post.body ? (
          <Translatable kind="feed" id={post.id} target={translateTarget(`${post.title ?? ""} ${post.body ?? ""}`)} variant="post">
            {post.title &&
              (isWork || detail ? (
                <TitleTag className={`mt-3 font-semibold leading-snug text-stone-900 ${isWork ? "text-base" : "text-xl"}`}>{post.title}</TitleTag>
              ) : (
                <h2 className="mt-3 text-lg font-semibold leading-snug text-stone-900">
                  <Link href={`/community/${post.id}`} className="hover:text-rose-600">
                    {post.title}
                  </Link>
                </h2>
              ))}
            {post.body &&
              (detail ? (
                <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed text-stone-800">{post.body}</p>
              ) : (
                <ClampText text={post.body} lines={isWork ? 3 : 5} className="mt-2 text-[15px] leading-relaxed text-stone-800" />
              ))}
          </Translatable>
        ) : null}
      </div>

      <PostInteractive
        post={{
          id: post.id,
          title: titleOf(post),
          body: post.body,
          likeCount: post.likeCount,
          images: post.images.map((i) => ({ id: i.id, key: i.key, width: i.width, height: i.height, exif: exifLine(i.exif) })),
          video: post.video
            ? { id: post.video.id, poster: post.video.posterKey ? `/media/${post.video.posterKey}` : null, durationSec: post.video.durationSec, width: post.video.width, height: post.video.height }
            : null,
        }}
        header={header}
        liked={liked}
        comments={comments}
        detail={detail}
        flags={{
          loggedIn: !!viewer,
          name: viewer?.name ?? null,
          avatar: viewer?.avatar ?? null,
          moderator,
          canDelete: owner || !!viewer?.isAdmin,
          canEdit: owner,
          canReport: !!viewer && !owner,
        }}
      />
    </article>
  );
}
