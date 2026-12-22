/*
 * Service worker của web app (PWA). Cố ý tối giản:
 * - Trang (điều hướng): luôn lấy mới từ mạng; mất mạng thì hiện /offline đã lưu sẵn.
 * - File tĩnh có mã băm (/_next/static) và biểu tượng app: lưu lại, lần sau lấy từ máy cho nhanh.
 * - Mọi thứ khác (API, ảnh /media, dữ liệu): không đụng tới, đi thẳng ra mạng.
 * - Thông báo đẩy (src/lib/push.ts): hiện thông báo kể cả khi app đã đóng; bấm vào thì mở đúng trang.
 * Đổi VERSION khi sửa file này để xóa bộ nhớ cũ.
 */
const VERSION = "v5";
const SHELL = `amo-shell-${VERSION}`;
const STATIC = `amo-static-${VERSION}`;
const OFFLINE = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll([OFFLINE, "/app/thiep-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE).then((r) => r || Response.error())));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/app/")) {
    event.respondWith(
      caches.open(STATIC).then((cache) =>
        cache.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            }),
        ),
      ),
    );
  }
});

// ============ Thông báo đẩy ============

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Amoframe";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/app/thiep-192.png",
      badge: "/app/badge-96.png",
      image: data.image || undefined,
      tag: data.tag || undefined,
      // Cùng tag (gộp lượt thích…) vẫn rung lại để người dùng biết có tin mới
      renotify: !!data.tag,
      data: { url: data.url || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/dashboard", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      // App đang mở: chuyển cửa sổ đó sang trang cần xem; chưa mở thì mở mới
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (win) return win.focus().then((w) => (w && "navigate" in w ? w.navigate(target.href) : self.clients.openWindow(target.href)));
      return self.clients.openWindow(target.href);
    }),
  );
});

// Trình duyệt tự đổi địa chỉ nhận (hết hạn): đăng ký lại và báo máy chủ
self.addEventListener("pushsubscriptionchange", (event) => {
  const old = event.oldSubscription;
  const opts = old && old.options;
  if (!opts || !opts.applicationServerKey) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: opts.applicationServerKey })
      .then((sub) => fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()), credentials: "include" })),
  );
});
