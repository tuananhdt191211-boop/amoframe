/**
 * Đường dẫn tiếng Việt cũ -> đường dẫn tiếng Anh (đổi tháng 12/2026). Link cũ vẫn còn ở thiệp đã gửi khách, tin nhắn,
 * thông báo đẩy đã lưu, Google: src/proxy.ts chuyển hướng 308 sang link mới bằng `legacyPath`.
 * "*" là đoạn động ([id], [slug]…): giữ nguyên rồi xét tiếp các đoạn con. /api không đổi (webhook, callback OAuth, lịch .ics).
 * Không import gì: proxy dùng được.
 */

type Node = { [vi: string]: [en: string, children?: Node] };

const TREE: Node = {
  "dang-ky": ["signup"],
  "dang-nhap": ["login"],
  "trang-chu": ["home"],
  "gioi-thieu": ["about"],
  "mau-thiep": ["templates", {
    "*": ["*", {
      "khung": ["frame"],
    }],
  }],
  "thiep": ["invite"],
  "xem-truoc": ["preview"],
  "kham-pha": ["explore"],
  "khoanh-khac": ["moments"],
  "cong-dong": ["community", {
    "*": ["*", {
      "sua": ["edit"],
    }],
  }],
  "dich-vu-cuoi": ["vendors"],
  "chinh-sach-quyen-rieng-tu": ["privacy"],
  "nha-hang": ["restaurant"],
  "hop-dong": ["contract"],
  "studio": ["studio", {
    "*": ["*", {
      "*": ["*", {
        "mo-khoa": ["unlock"],
      }],
    }],
  }],
  "quan-ly": ["dashboard", {
    "tao-moi": ["new"],
    "toi": ["me"],
    "tai-khoan": ["account"],
    "blog": ["blog", {
      "viet": ["new"],
    }],
    "dich-vu": ["vendors", {
      "moi": ["new"],
      "nhan-trang": ["claim"],
    }],
    "studio": ["studio", {
      "da-luu": ["saved"],
      "ten-mien": ["domain"],
      "lich": ["calendar"],
      "hop-dong": ["contracts", {
        "moi": ["new"],
        "cai-dat": ["settings"],
        "*": ["*", {
          "sua": ["edit"],
        }],
      }],
    }],
    "*": ["*", {
      "khach-moi": ["guests"],
      "nang-cap": ["upgrade"],
    }],
  }],
  "admin": ["admin", {
    "dang-nhap": ["login"],
    "binh-luan": ["comments"],
    "cai-dat": ["settings"],
    "can-xu-ly": ["inbox"],
    "cong-dong": ["community"],
    "dich-vu": ["vendors"],
    "do-trang-tri": ["decor"],
    "doanh-thu": ["revenue"],
    "don-hang": ["orders"],
    "he-thong": ["system"],
    "kiem-duyet": ["moderation"],
    "nguoi-dung": ["users"],
    "nhac": ["music"],
    "nhan-vien": ["staff"],
    "nhat-ky": ["audit-log"],
    "thiep": ["invitations"],
    "tim": ["search"],
  }],
};

/** Đường dẫn mới cho một đường dẫn cũ (giữ /en và query do người gọi ghép); null nếu không phải đường dẫn cũ */
export function legacyPath(pathname: string): string | null {
  const segs = pathname.split("/").slice(1);
  const out: string[] = [];
  let node: Node | undefined = TREE;
  let changed = false;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (i === 0 && s === "en") {
      out.push(s);
      continue;
    }
    const hit: [string, Node?] | undefined = node && s !== "*" ? node[s] : undefined;
    if (hit) {
      if (hit[0] !== s) changed = true;
      out.push(hit[0]);
      node = hit[1];
    } else if (node?.["*"] && s) {
      out.push(s);
      node = node["*"][1];
    } else {
      out.push(...segs.slice(i));
      break;
    }
  }
  return changed ? `/${out.join("/")}` : null;
}

/** Đoạn đầu của mọi đường dẫn cũ (để tên miền riêng của Studio không coi chúng là tên album) */
export const LEGACY_TOP = Object.keys(TREE);
