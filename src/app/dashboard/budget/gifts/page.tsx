import { redirect } from "next/navigation";

/** Sổ tiền mừng nay là một tab của trang Thu chi; giữ địa chỉ cũ cho liên kết đã lưu */
export default function GiftBookPage() {
  redirect("/dashboard/budget?so=tien-mung");
}
