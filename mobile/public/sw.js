/*
 * Service worker của app Amoframe Studio cài từ web (phạm vi /studio-app/): nhận thông báo và mở đúng màn trong app.
 * Chỉ được đăng ký khi người dùng bật thông báo (src/lib/push.ts). Mất mạng thì dùng trang /offline mà /sw.js của trang chính đã lưu.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match("/offline").then((r) => r || Response.error())));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Amoframe Studio", {
      body: data.body || "",
      icon: "/studio-app/pwa/icon-192.png",
      badge: "/app/badge-96.png",
      image: data.image || undefined,
      tag: data.tag || undefined,
      renotify: !!data.tag,
      data: { url: data.url || "/studio-app" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/studio-app", self.location.origin);
  if (target.origin !== self.location.origin) return;
  const inApp = (url) => /^\/studio-app(\/|$)/.test(new URL(url).pathname);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (wins) => {
      // Chỉ dùng lại cửa sổ của app Studio, không đụng tới app Thiệp hay web đang mở
      const win = inApp(target.href) && wins.find((w) => inApp(w.url));
      if (!win) return self.clients.openWindow(target.href);
      const focused = await win.focus().catch(() => win);
      return focused.navigate(target.href).catch(() => self.clients.openWindow(target.href));
    }),
  );
});

// Trình duyệt tự đổi địa chỉ nhận: đăng ký lại và báo máy chủ
self.addEventListener("pushsubscriptionchange", (event) => {
  const opts = event.oldSubscription && event.oldSubscription.options;
  if (!opts || !opts.applicationServerKey) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: opts.applicationServerKey })
      .then((sub) => fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...sub.toJSON(), app: "studio" }), credentials: "include" })),
  );
});
