import "server-only";
import bcrypt from "bcryptjs";
import { ApiError } from "./app-api";

/** Khóa album bằng PIN gửi khách (PIN chỉ lưu dạng băm, như form album trên web) */
export async function albumLock(input: unknown) {
  const passcode = String(input ?? "").trim();
  if (passcode.length < 4 || passcode.length > 64) throw new ApiError("Cần nhập mã PIN (tối thiểu 4 ký tự)");
  return { visibility: "PASSCODE" as const, passcodeHash: await bcrypt.hash(passcode, 10) };
}
