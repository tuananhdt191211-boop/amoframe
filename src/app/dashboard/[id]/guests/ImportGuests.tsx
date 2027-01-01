"use client";

import { useMemo, useRef, useState } from "react";
import { addSmartGuests } from "@/app/actions/guests";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import { SIDE_LABEL, SIDE_LABEL_EN } from "@/lib/events";
import type { SmartParsedGuest } from "@/lib/guest-import";
import { GUEST_LIMITS, nameKey } from "@/lib/guests";
import { SideSelect } from "./GuestManager";

const MAX_FILE = 10 * 1024 * 1024;

type Props = {
  weddingId: string;
  hasSides: boolean;
  groups: string[];
  /** Tên khách đã có trong danh sách, để báo trùng trước khi nhập */
  existing: string[];
  onDone: (message: string) => void;
};

/**
 * Nhập khách từ file Excel / Word (đọc ngay trên máy người dùng, file không gửi lên server) hoặc link Google Sheets / Docs.
 * Luôn cho xem lại trước: file thật hay có dòng tựa, dòng tổng cộng lẫn vào danh sách.
 */
export function ImportGuests({ weddingId, hasSides, groups, existing, onDone }: Props) {
  const tr = useTr();
  const sideLabel = useSiteLang() === "en" ? SIDE_LABEL_EN : SIDE_LABEL;
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ source: string; rows: SmartParsedGuest[] } | null>(null);

  // Trùng với danh sách đang có, hoặc trùng dòng trước trong chính file
  const rows = useMemo(() => {
    const seen = new Set(existing.map(nameKey));
    return (found?.rows ?? []).map((g) => {
      const k = nameKey(g.name);
      const dup = seen.has(k);
      seen.add(k);
      return { g, dup };
    });
  }, [found, existing]);
  const fresh = rows.filter((r) => !r.dup).map((r) => r.g);
  const dups = rows.length - fresh.length;

  function show(source: string, guests: SmartParsedGuest[]) {
    if (guests.length) setFound({ source, rows: guests });
    else setError(tr("Không thấy tên khách nào trong file. File cần có một cột tên khách.", "No guest names found. The file needs a column of guest names."));
  }

  async function readFile(file: File) {
    setError(null);
    if (!/\.(xlsx|csv|docx|txt)$/i.test(file.name)) {
      setError(
        tr(
          "Chỉ đọc được file .xlsx, .csv, .docx hoặc .txt. File .xls, .doc cũ thì mở ra rồi lưu lại dạng .xlsx, .docx.",
          "Only .xlsx, .csv, .docx or .txt files work. Open old .xls or .doc files and save them as .xlsx or .docx.",
        ),
      );
      return;
    }
    if (file.size > MAX_FILE) {
      setError(tr("File lớn quá 10MB.", "The file is over 10MB."));
      return;
    }
    setBusy("read");
    try {
      const { parseOfficeFile } = await import("@/lib/guest-import");
      show(file.name, await parseOfficeFile(file));
    } catch {
      setError(tr("Không đọc được file này. Bạn thử lưu lại dạng .xlsx rồi chọn lại nhé.", "Could not read this file. Try saving it as .xlsx and choose it again."));
    } finally {
      setBusy(null);
    }
  }

  async function readUrl() {
    setError(null);
    setBusy("read");
    try {
      const res = await fetch("/api/guests/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as { guests?: SmartParsedGuest[]; error?: string };
      if (!res.ok || !data.guests) setError(data.error ?? tr("Không đọc được link này", "Could not read this link"));
      else show("Google", data.guests);
    } catch {
      setError(tr("Mất kết nối, thử lại nhé", "Connection lost, please try again"));
    } finally {
      setBusy(null);
    }
  }

  async function save(fd: FormData) {
    setError(null);
    setBusy("save");
    let added = 0;
    try {
      // Server nhận tối đa GUEST_LIMITS.perPaste khách mỗi lần
      for (let i = 0; i < fresh.length; i += GUEST_LIMITS.perPaste) {
        const res = await addSmartGuests(weddingId, fresh.slice(i, i + GUEST_LIMITS.perPaste), String(fd.get("group") ?? ""), String(fd.get("side") ?? "both"));
        if (res.error) {
          setError(added ? `${tr(`Đã nhập ${added} khách.`, `Imported ${added} guests.`)} ${res.error}` : res.error);
          return;
        }
        added += res.added ?? 0;
      }
      onDone(tr(`Đã nhập ${added} khách`, `Imported ${added} guest${added === 1 ? "" : "s"}`));
    } catch {
      setError(
        tr(
          `Mất kết nối${added ? ` sau khi nhập ${added} khách` : ""}. Bấm nhập lại, tên đã có sẽ được bỏ qua.`,
          `Connection lost${added ? ` after ${added} guests` : ""}. Import again, names already added are skipped.`,
        ),
      );
    } finally {
      setBusy(null);
    }
  }

  if (found) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(new FormData(e.currentTarget));
        }}
        className="card space-y-4"
      >
        <div>
          <p className="break-words font-semibold text-stone-900">{tr(`Xem lại ${rows.length} khách từ ${found.source}`, `Review ${rows.length} guests from ${found.source}`)}</p>
          <p className="mt-0.5 text-xs text-stone-500">
            {tr("Bấm ✕ để bỏ dòng không phải khách.", "Tap ✕ to drop a row that is not a guest.")}
            {dups > 0 && ` ${tr(`${dups} tên trùng sẽ được bỏ qua.`, `${dups} duplicate name${dups === 1 ? "" : "s"} will be skipped.`)}`}
          </p>
        </div>
        <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200">
          {rows.map(({ g, dup }, i) => (
            <li key={i} className={`flex items-center gap-3 px-3 py-2 text-sm ${dup ? "opacity-50" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium text-stone-900">
                  {g.name}
                  {dup && <span className="ml-2 text-xs font-normal text-stone-500">{tr("trùng tên", "duplicate")}</span>}
                </p>
                <p className="break-words text-xs text-stone-500">
                  {[g.group, g.side && g.side !== "both" ? sideLabel[g.side] : null, g.phone, g.note].filter(Boolean).join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFound({ ...found, rows: found.rows.filter((_, j) => j !== i) })}
                aria-label={tr(`Bỏ ${g.name}`, `Drop ${g.name}`)}
                className="shrink-0 rounded-full px-2.5 py-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
        <div className={`grid gap-3 ${hasSides ? "sm:grid-cols-2" : ""}`}>
          <label className="block">
            <span className="field-label">{tr("Nhóm (cho dòng chưa ghi nhóm)", "Group (for rows without one)")}</span>
            <input name="group" list="import-groups" maxLength={GUEST_LIMITS.group} placeholder={tr("VD: Bạn đại học", "e.g. University friends")} className="field-input" />
            <datalist id="import-groups">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </label>
          {hasSides && <SideSelect />}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button disabled={!!busy || !fresh.length} className="btn-primary px-5 py-2 text-sm">
            {busy ? tr("Đang nhập…", "Importing…") : fresh.length ? tr(`Nhập ${fresh.length} khách`, `Import ${fresh.length} guest${fresh.length === 1 ? "" : "s"}`) : tr("Không có khách mới", "No new guests")}
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => {
              setFound(null);
              setError(null);
            }}
            className="btn-secondary px-5 py-2 text-sm"
          >
            {tr("Chọn file khác", "Choose another file")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="card space-y-5">
      <div>
        <p className="field-label">{tr("File Excel hoặc Word", "Excel or Word file")}</p>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv,.docx,.txt"
          className="sr-only"
          tabIndex={-1}
          aria-label={tr("Chọn file danh sách khách", "Choose a guest list file")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // chọn lại đúng file vừa sửa vẫn đọc
            if (file) void readFile(file);
          }}
        />
        <button type="button" disabled={!!busy} onClick={() => fileRef.current?.click()} className="btn-primary px-5 py-2 text-sm">
          <Icon name="upload" /> {busy === "read" ? tr("Đang đọc…", "Reading…") : tr("Chọn file", "Choose a file")}
        </button>
        <p className="mt-2 text-xs text-stone-500">
          {tr(
            "Nhận .xlsx, .csv, .docx, .txt. Cột nên có: Tên, Nhóm, SĐT, Bên (nhà trai / nhà gái), Ghi chú.",
            "Takes .xlsx, .csv, .docx, .txt. Useful columns: Name, Group, Phone, Side (groom / bride), Note.",
          )}
        </p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void readUrl();
        }}
        className="border-t border-stone-100 pt-5"
      >
        <label className="block">
          <span className="field-label">{tr("Hoặc link Google Sheets / Google Docs", "Or a Google Sheets / Google Docs link")}</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} required inputMode="url" placeholder="https://docs.google.com/spreadsheets/d/…" className="field-input" />
        </label>
        <p className="mt-1 text-xs text-stone-500">
          {tr("File cần bật Chia sẻ, “Bất kỳ ai có đường liên kết”.", "The file must be shared with “Anyone with the link”.")}
        </p>
        <button disabled={!!busy} className="btn-secondary mt-3 px-5 py-2 text-sm">
          {busy === "read" ? tr("Đang đọc…", "Reading…") : tr("Đọc link", "Read the link")}
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
