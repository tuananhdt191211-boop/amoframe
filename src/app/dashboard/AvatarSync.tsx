"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Chạy khi server thấy ảnh tài khoản và ảnh Studio lệch nhau: đồng bộ một lần rồi tải lại dữ liệu */
export function AvatarSync() {
  const router = useRouter();
  useEffect(() => {
    if (sessionStorage.getItem("avatar-sync")) return;
    sessionStorage.setItem("avatar-sync", "1");
    fetch("/api/tai-khoan/dong-bo-anh", { method: "POST" })
      .then((r) => r.json())
      .then((d) => d.changed && router.refresh())
      .catch(() => {});
  }, [router]);
  return null;
}
