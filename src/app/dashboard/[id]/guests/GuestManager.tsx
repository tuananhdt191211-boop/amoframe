"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { addGuests, deleteGuests, markGuestsSent, updateGuest, type GuestActionState } from "@/app/actions/guests";
import { SIDE_LABEL, SIDE_LABEL_EN, isSide } from "@/lib/events";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import {
  DEFAULT_INVITE_MESSAGE,
  DEFAULT_INVITE_MESSAGE_EN,
  STATUS_LABEL_EN,
  GUEST_LIMITS,
  STATUS_LABEL,
  guestLink,
  inviteMessage,
  nameKey,
  type GuestStatus,
} from "@/lib/guests";
import { Icon } from "@/components/MenuIcon";
import { ImportGuests } from "./ImportGuests";

export type GuestRow = {
  id: string;
  token: string;
  name: string;
  side: string;
  group: string | null;
  phone: string | null;
  note: string | null;
  sent: boolean;
  openCount: number;
  lastOpenAt: string | null;
  status: GuestStatus;
  /** Số người sẽ đến (theo câu trả lời RSVP) */
  people: number;
  /** Câu trả lời đoán theo tên (gửi từ link chung), không chắc chắn */
  guessed: boolean;
  /** Mã các lễ khách chọn dự (chỉ có khi thiệp nhiều lễ) */
  events: string[];
};

type Props = {
  weddingId: string;
  baseUrl: string;
  couple: string;
  dateText: string;
  /** Ngôn ngữ của thiệp: chọn lời mời mặc định */
  inviteLang: "vi" | "en";
  hasSides: boolean;
  /** Các lễ của thiệp nhiều lễ, xếp theo ngày; rỗng = một lễ */
  events: { id: string; title: string }[];
  guests: GuestRow[];
};

const STATUS_CHIP: Record<GuestStatus, string> = {
  new: "bg-stone-100 text-stone-600",
  sent: "bg-sky-50 text-sky-700",
  opened: "bg-violet-50 text-violet-700",
  yes: "bg-emerald-50 text-emerald-700",
  no: "bg-stone-200 text-stone-600",
  maybe: "bg-amber-50 text-amber-700",
};

const FILTERS: [string, string, string][] = [
  ["all", "Tất cả", "All"],
  ["new", "Chưa gửi", "Not sent"],
  ["waiting", "Đã gửi, chưa xem", "Sent, not opened"],
  ["opened", "Đã xem, chưa trả lời", "Opened, no reply"],
  ["yes", "Sẽ đến", "Coming"],
  ["maybe", "Chưa chắc", "Not sure"],
  ["no", "Không đến", "Not coming"],
];

function matches(g: GuestRow, f: string) {
  if (f === "all") return true;
  if (f === "waiting") return g.status === "sent";
  return g.status === f;
}

const ago = (iso: string, en: boolean) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 60) return en ? `${Math.max(1, m)} min ago` : `${Math.max(1, m)} phút trước`;
  if (m < 60 * 24) return en ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 60)} giờ trước`;
  return en ? `${Math.round(m / 60 / 24)} days ago` : `${Math.round(m / 60 / 24)} ngày trước`;
};

function csvCell(v: string | number | null) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function download(name: string, text: string) {
  // BOM để Excel đọc đúng tiếng Việt
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function GuestManager({ weddingId, baseUrl, couple, dateText, inviteLang, hasSides, events, guests }: Props) {
  const tr = useTr();
  const en = useSiteLang() === "en";
  const statusLabel = en ? STATUS_LABEL_EN : STATUS_LABEL;
  const sideLabel = en ? SIDE_LABEL_EN : SIDE_LABEL;
  const defaultMsg = inviteLang === "en" ? DEFAULT_INVITE_MESSAGE_EN : DEFAULT_INVITE_MESSAGE;
  const [, start] = useTransition();
  const [panel, setPanel] = useState<"add" | "import" | "msg" | null>(guests.length ? null : "add");
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [side, setSide] = useState("");
  const [group, setGroup] = useState("");
  const [event, setEvent] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const storeKey = `guest-msg:${weddingId}`;
  const [template, setTemplate] = useState(() =>
    typeof window === "undefined" ? defaultMsg : (localStorage.getItem(storeKey) ?? defaultMsg),
  );

  const groups = useMemo(() => [...new Set(guests.map((g) => g.group).filter((x): x is string => !!x))].sort(), [guests]);
  const shown = useMemo(() => {
    const k = nameKey(q);
    return guests.filter(
      (g) =>
        matches(g, filter) &&
        (!side || g.side === side) &&
        (!event || g.events.includes(event)) &&
        (!group || (group === "-" ? !g.group : g.group === group)) &&
        (!k || nameKey(`${g.name} ${g.group ?? ""} ${g.phone ?? ""}`).includes(k)),
    );
  }, [guests, filter, q, side, group, event]);

  const stats = useMemo(
    () => ({
      total: guests.length,
      sent: guests.filter((g) => g.sent).length,
      // Đã trả lời thì chắc chắn đã xem (lượt xem có thể không đếm được, VD trình duyệt chặn JS)
      opened: guests.filter((g) => g.openCount > 0 || ["yes", "no", "maybe"].includes(g.status)).length,
      yes: guests.filter((g) => g.status === "yes").length,
      people: guests.reduce((s, g) => s + g.people, 0),
      no: guests.filter((g) => g.status === "no").length,
    }),
    [guests],
  );

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };
  const titlesOf = (g: GuestRow) => events.filter((e) => g.events.includes(e.id)).map((e) => e.title).join(", ");
  const linkOf = (g: GuestRow) => guestLink(baseUrl, g);
  const messageOf = (g: GuestRow) => inviteMessage(template.trim() ? template : defaultMsg, { ten: g.name, link: linkOf(g), cap_doi: couple, ngay: dateText });

  async function send(g: GuestRow) {
    const text = messageOf(g);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        flash(tr(`Đã sao chép lời mời cho ${g.name}: dán vào Zalo / Messenger`, `Invitation for ${g.name} copied: paste it into Zalo / Messenger`));
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // người dùng đóng bảng chia sẻ
      await navigator.clipboard.writeText(text).catch(() => {});
      flash(tr("Đã sao chép lời mời", "Invitation copied"));
    }
    if (!g.sent) start(() => markGuestsSent(weddingId, [g.id], true));
  }

  async function copyLink(g: GuestRow) {
    await navigator.clipboard.writeText(linkOf(g));
    flash(tr("Đã sao chép link riêng", "Personal link copied"));
  }

  const selected = guests.filter((g) => picked.has(g.id));
  const allShownPicked = shown.length > 0 && shown.every((g) => picked.has(g.id));

  async function copySelected() {
    await navigator.clipboard.writeText(selected.map(messageOf).join("\n\n———\n\n"));
    start(() => markGuestsSent(weddingId, selected.map((g) => g.id), true));
    flash(tr(`Đã sao chép ${selected.length} lời mời`, `${selected.length} invitations copied`));
  }

  function exportCsv() {
    const head = en
      ? ["Guest", "Group", "Side", "Phone", "Status", "People coming", ...(events.length ? ["Events"] : []), "Opens", "Personal link", "Note"]
      : ["Tên khách", "Nhóm", "Bên", "SĐT", "Trạng thái", "Số người đến", ...(events.length ? ["Dự lễ"] : []), "Lượt xem", "Link riêng", "Ghi chú"];
    const lines = shown.map((g) =>
      [g.name, g.group, isSide(g.side) ? sideLabel[g.side] : "", g.phone, statusLabel[g.status], g.people || "", ...(events.length ? [titlesOf(g)] : []), g.openCount, linkOf(g), g.note]
        .map(csvCell)
        .join(","),
    );
    download(`${en ? "guests" : "khach-moi"}-${new Date().toISOString().slice(0, 10)}.csv`, [head.join(","), ...lines].join("\n"));
  }

  return (
    <div className="space-y-5">
      {/* Tổng quan */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={tr("Khách mời", "Guests")} value={stats.total} />
        <Stat label={tr("Đã gửi thiệp", "Sent")} value={stats.sent} sub={stats.total ? `${Math.round((stats.sent / stats.total) * 100)}%` : undefined} />
        <Stat label={tr("Đã xem thiệp", "Opened")} value={stats.opened} />
        <Stat
          label={tr("Sẽ đến", "Coming")}
          value={stats.yes}
          sub={stats.people ? tr(`${stats.people} người${stats.no ? ` · ${stats.no} từ chối` : ""}`, `${stats.people} people${stats.no ? ` · ${stats.no} declined` : ""}`) : undefined}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setPanel(panel === "add" ? null : "add")} className="btn-primary px-4 py-2 text-sm">
          <Icon name="plus" /> {tr("Thêm khách", "Add guests")}
        </button>
        <button type="button" onClick={() => setPanel(panel === "import" ? null : "import")} className="btn-secondary px-4 py-2 text-sm">
          <Icon name="upload" /> {tr("Nhập từ file", "Import a file")}
        </button>
        <button type="button" onClick={() => setPanel(panel === "msg" ? null : "msg")} className="btn-secondary px-4 py-2 text-sm">
          <Icon name="invite" /> {tr("Lời mời gửi kèm", "Invitation message")}
        </button>
        {guests.length > 0 && (
          <button type="button" onClick={exportCsv} className="btn-secondary px-4 py-2 text-sm">
            <Icon name="download" /> {tr("Xuất Excel (CSV)", "Export to Excel (CSV)")}
          </button>
        )}
      </div>

      {panel === "add" && <AddPanel weddingId={weddingId} hasSides={hasSides} groups={groups} onDone={flash} />}

      {panel === "import" && (
        <ImportGuests
          weddingId={weddingId}
          hasSides={hasSides}
          groups={groups}
          existing={guests.map((g) => g.name)}
          onDone={(m) => {
            flash(m);
            setPanel(null);
          }}
        />
      )}

      {panel === "msg" && (
        <div className="card space-y-3">
          <label className="block">
            <span className="field-label">{tr("Lời mời gửi kèm link (dùng cho nút Gửi)", "Message sent with the link (used by Send)")}</span>
            <textarea
              value={template}
              onChange={(e) => {
                setTemplate(e.target.value);
                localStorage.setItem(storeKey, e.target.value);
              }}
              rows={4}
              className="field-input"
            />
          </label>
          <p className="text-xs text-stone-500">
            {tr("Chèn", "Insert")} <code>{"{ten}"}</code> {tr("tên khách", "guest name")}, <code>{"{link}"}</code> {tr("link riêng", "personal link")},{" "}
            <code>{"{cap_doi}"}</code> {tr("tên cô dâu chú rể", "couple names")}, <code>{"{ngay}"}</code> {tr("ngày cưới", "wedding date")}.{" "}
            <button
              type="button"
              className="font-semibold text-rose-600 hover:underline"
              onClick={() => {
                setTemplate(defaultMsg);
                localStorage.removeItem(storeKey);
              }}
            >
              {tr("Dùng lời mặc định", "Use the default message")}
            </button>
          </p>
          {guests[0] && (
            <p className="whitespace-pre-line rounded-xl bg-stone-50 p-3 text-sm text-stone-700">{messageOf(guests[0])}</p>
          )}
        </div>
      )}

      {guests.length > 0 && (
        <div className="card space-y-4 !p-0">
          {/* Bộ lọc */}
          <div className="space-y-3 border-b border-stone-100 p-4">
            <div className="flex flex-wrap gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label={tr("Tìm tên, nhóm, SĐT…", "Search name, group, phone…")} placeholder={tr("Tìm tên, nhóm, SĐT…", "Search name, group, phone…")}
                className="field-input min-w-0 flex-1 basis-full !py-2 sm:max-w-xs sm:basis-0"
              />
              {hasSides && (
                <select value={side} aria-label={tr("Lọc theo nhà", "Filter by side")} onChange={(e) => setSide(e.target.value)} className="field-input w-auto flex-1 !py-2 sm:flex-none">
                  <option value="">{tr("Cả hai họ", "Both families")}</option>
                  <option value="groom">{tr("Nhà trai", "Groom's family")}</option>
                  <option value="bride">{tr("Nhà gái", "Bride's family")}</option>
                  <option value="both">{tr("Khách chung", "Shared guests")}</option>
                </select>
              )}
              {events.length > 0 && (
                <select value={event} aria-label={tr("Lọc theo tiệc", "Filter by event")} onChange={(e) => setEvent(e.target.value)} className="field-input w-auto min-w-0 flex-1 !py-2 sm:flex-none">
                  <option value="">{tr("Mọi lễ", "All events")}</option>
                  {events.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
              )}
              {groups.length > 0 && (
                <select value={group} aria-label={tr("Lọc theo nhóm", "Filter by group")} onChange={(e) => setGroup(e.target.value)} className="field-input w-auto flex-1 !py-2 sm:flex-none">
                  <option value="">{tr("Mọi nhóm", "All groups")}</option>
                  {groups.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                  <option value="-">{tr("Chưa xếp nhóm", "No group")}</option>
                </select>
              )}
            </div>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {FILTERS.map(([v, vi, enLabel]) => {
                const n = guests.filter((g) => matches(g, v)).length;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setFilter(v)}
                    className={`shrink-0 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      filter === v ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                    }`}
                  >
                    {en ? enLabel : vi} <span className="opacity-60">{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chọn nhiều */}
          <div className="flex flex-wrap items-center gap-3 px-4 text-sm">
            <label className="flex items-center gap-2 text-stone-600">
              <input
                type="checkbox"
                checked={allShownPicked}
                onChange={() => setPicked(allShownPicked ? new Set() : new Set(shown.map((g) => g.id)))}
              />
              {tr(`Chọn ${shown.length} khách đang hiện`, `Select the ${shown.length} guests shown`)}
            </label>
            {selected.length > 0 && (
              <>
                <span className="text-stone-400">·</span>
                <button type="button" onClick={copySelected} className="font-semibold text-rose-600 hover:underline">
                  {tr(`Sao chép ${selected.length} lời mời`, `Copy ${selected.length} invitations`)}
                </button>
                <button
                  type="button"
                  onClick={() => start(() => markGuestsSent(weddingId, selected.map((g) => g.id), true))}
                  className="text-stone-600 hover:underline"
                >
                  {tr("Đánh dấu đã gửi", "Mark as sent")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      !confirm(
                        tr(
                          `Xóa ${selected.length} khách khỏi danh sách? Link riêng của họ vẫn mở được thiệp nhưng không còn ghi tên.`,
                          `Remove ${selected.length} guests from the list? Their links still open the invitation, without their names.`,
                        ),
                      )
                    )
                      return;
                    start(() => deleteGuests(weddingId, selected.map((g) => g.id)));
                    setPicked(new Set());
                  }}
                  className="text-red-600 hover:underline"
                >
                  {tr("Xóa", "Delete")}
                </button>
              </>
            )}
          </div>

          <ul className="divide-y divide-stone-100">
            {shown.map((g) => (
              <li key={g.id} className="px-4 py-3">
                {editing === g.id ? (
                  <EditGuest weddingId={weddingId} guest={g} hasSides={hasSides} groups={groups} onClose={() => setEditing(null)} />
                ) : (
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1.5"
                      checked={picked.has(g.id)}
                      onChange={() => {
                        const next = new Set(picked);
                        if (next.has(g.id)) next.delete(g.id);
                        else next.add(g.id);
                        setPicked(next);
                      }}
                      aria-label={tr(`Chọn ${g.name}`, `Select ${g.name}`)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-semibold text-stone-900">{g.name}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_CHIP[g.status]}`}>
                          {statusLabel[g.status]}
                          {g.people > 0 && ` · ${g.people} ${tr("người", "people")}`}
                          {g.guessed && " (?)"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {[
                          g.group,
                          hasSides && isSide(g.side) && g.side !== "both" ? sideLabel[g.side] : null,
                          g.phone,
                          g.events.length > 0 ? `${tr("dự", "joining")} ${titlesOf(g)}` : null,
                          g.openCount > 0 && g.lastOpenAt ? `${tr(`xem ${g.openCount} lần`, `opened ${g.openCount}×`)} · ${ago(g.lastOpenAt, en)}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        {g.guessed && (
                          <span title={tr("Khách trả lời từ link chung, khớp theo tên", "Replied from the shared link, matched by name")}>
                            {" "}
                            · {tr("trả lời từ link chung", "replied from the shared link")}
                          </span>
                        )}
                      </p>
                      {g.note && <p className="mt-1 text-xs italic text-stone-500">{g.note}</p>}
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => send(g)}
                        className="rounded-md bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-600"
                      >
                        {g.sent ? tr("Gửi lại", "Resend") : tr("Gửi", "Send")}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyLink(g)}
                        title={tr("Sao chép link riêng", "Copy personal link")}
                        className="rounded-full border border-stone-200 px-2.5 py-1.5 text-xs text-stone-600 hover:bg-stone-50"
                      >
                        <Icon name="link" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(g.id)}
                        title={tr("Sửa", "Edit")}
                        className="rounded-full border border-stone-200 px-2.5 py-1.5 text-xs text-stone-600 hover:bg-stone-50"
                      >
                        <Icon name="edit" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-8 text-center text-sm text-stone-500">{tr("Không có khách nào khớp bộ lọc.", "No guests match the filters.")}</li>}
          </ul>
        </div>
      )}

      {toast && (
        <div className="above-tabbar fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" role="status">
          <p className="rounded-lg bg-stone-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</p>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white/80 p-4">
      <p className="text-xs font-semibold text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-stone-900">{value}</p>
      {sub && <p className="text-xs text-stone-500">{sub}</p>}
    </div>
  );
}

export function SideSelect({ defaultValue = "both" }: { defaultValue?: string }) {
  const tr = useTr();
  return (
    <label className="block">
      <span className="field-label">{tr("Khách của", "Guest of")}</span>
      <select name="side" defaultValue={defaultValue} className="field-input">
        <option value="both">{tr("Cả hai họ", "Both families")}</option>
        <option value="groom">{tr("Nhà trai", "Groom's family")}</option>
        <option value="bride">{tr("Nhà gái", "Bride's family")}</option>
      </select>
    </label>
  );
}

function AddPanel({ weddingId, hasSides, groups, onDone }: { weddingId: string; hasSides: boolean; groups: string[]; onDone: (m: string) => void }) {
  const tr = useTr();
  const [state, action, pending] = useActionState(async (prev: GuestActionState, fd: FormData) => {
    const res = await addGuests(weddingId, prev, fd);
    if (res.ok && res.message) onDone(res.message);
    return res;
  }, {});
  return (
    <form action={action} className="card space-y-4">
      <label className="block">
        <span className="field-label">{tr("Tên khách, mỗi dòng một khách", "Guest names, one per line")}</span>
        <textarea
          name="text"
          rows={7}
          required
          className="field-input font-mono text-sm"
          placeholder={tr(
            "Anh Nam và gia đình\nChị Lan + người thương | Đồng nghiệp | 0901234567\nBác Hùng | Họ hàng",
            "Nam and family\nLan + partner | Colleagues | 0901234567\nUncle Hung | Relatives",
          )}
        />
      </label>
      <p className="text-xs text-stone-500">
        {tr("Dán thẳng từ Excel / Google Sheets được (cột Tên, Nhóm, SĐT), hoặc ngăn cột bằng dấu", "Paste straight from Excel / Google Sheets (Name, Group, Phone columns), or separate columns with")}{" "}
        <code>|</code>. {tr("Tên trùng với danh sách sẽ được bỏ qua.", "Names already on the list are skipped.")}{" "}
        {tr(`Tối đa ${GUEST_LIMITS.perPaste} khách mỗi lần.`, `Up to ${GUEST_LIMITS.perPaste} guests at a time.`)}
      </p>
      <div className={`grid gap-3 ${hasSides ? "sm:grid-cols-2" : ""}`}>
        <label className="block">
          <span className="field-label">{tr("Nhóm cho cả danh sách (nếu dòng không ghi)", "Group for the whole list (if a line has none)")}</span>
          <input name="group" list="guest-groups" maxLength={GUEST_LIMITS.group} placeholder={tr("VD: Bạn đại học", "e.g. University friends")} className="field-input" />
          <datalist id="guest-groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
        {hasSides && <SideSelect />}
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="btn-primary px-5 py-2 text-sm">
        {pending ? tr("Đang thêm…", "Adding…") : tr("Thêm vào danh sách", "Add to the list")}
      </button>
    </form>
  );
}

function EditGuest({
  weddingId,
  guest,
  hasSides,
  groups,
  onClose,
}: {
  weddingId: string;
  guest: GuestRow;
  hasSides: boolean;
  groups: string[];
  onClose: () => void;
}) {
  const [, start] = useTransition();
  const tr = useTr();
  const [state, action, pending] = useActionState(async (prev: GuestActionState, fd: FormData) => {
    const res = await updateGuest(weddingId, guest.id, prev, fd);
    if (res.ok) onClose();
    return res;
  }, {});
  return (
    <form action={action} className="space-y-3 rounded-2xl bg-stone-50 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">{tr("Tên trên thiệp", "Name on the invitation")}</span>
          <input name="name" defaultValue={guest.name} required maxLength={GUEST_LIMITS.name} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{tr("Nhóm", "Group")}</span>
          <input name="group" defaultValue={guest.group ?? ""} list="guest-groups-edit" maxLength={GUEST_LIMITS.group} className="field-input" />
          <datalist id="guest-groups-edit">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="field-label">{tr("Số điện thoại", "Phone number")}</span>
          <input name="phone" defaultValue={guest.phone ?? ""} inputMode="tel" maxLength={GUEST_LIMITS.phone} className="field-input" />
        </label>
        {hasSides ? <SideSelect defaultValue={guest.side} /> : <input type="hidden" name="side" value={guest.side} />}
        <label className="block sm:col-span-2">
          <span className="field-label">{tr("Ghi chú (chỉ bạn thấy)", "Note (only you see it)")}</span>
          <input name="note" defaultValue={guest.note ?? ""} maxLength={GUEST_LIMITS.note} className="field-input" />
        </label>
      </div>
      <p className="text-xs text-stone-500">{tr("Đổi tên thì link đã gửi vẫn hiện tên mới.", "Links already sent will show the new name.")}</p>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={pending} className="btn-primary px-4 py-2 text-sm">
          {tr("Lưu", "Save")}
        </button>
        <button type="button" onClick={onClose} className="btn-secondary px-4 py-2 text-sm">
          {tr("Hủy", "Cancel")}
        </button>
        {guest.sent && (
          <button
            type="button"
            onClick={() => start(() => markGuestsSent(weddingId, [guest.id], false))}
            className="text-sm text-stone-600 hover:underline"
          >
            {tr("Đánh dấu chưa gửi", "Mark as not sent")}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (confirm(tr(`Xóa ${guest.name} khỏi danh sách?`, `Remove ${guest.name} from the list?`))) start(() => deleteGuests(weddingId, [guest.id]));
          }}
          className="ml-auto text-sm text-red-600 hover:underline"
        >
          {tr("Xóa khách", "Remove guest")}
        </button>
      </div>
    </form>
  );
}
