import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { request } from "./api";

export type ImageKind = "avatar" | "cover" | "watermark";

/** Trình duyệt không tự nén ảnh như iOS / Android: thu ảnh lớn về 2.000px để không vượt mức nhận của máy chủ */
async function shrink(file: Blob): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("canvas"))), "image/jpeg", 0.88));
}

/** Chọn một ảnh rồi gửi lên hồ sơ. Trả false nếu người dùng thôi giữa chừng. Logo đóng dấu giữ nguyên PNG trong suốt */
export async function pickProfileImage(kind: ImageKind) {
  const logo = kind === "watermark";
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: logo ? 1 : 0.7,
    allowsEditing: kind === "avatar",
    aspect: [1, 1],
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const asset = res.assets?.[0];
  if (res.canceled || !asset) return false;
  let type = asset.mimeType ?? "image/jpeg";
  let body: Blob | Uint8Array;
  if (asset.file) {
    body = logo ? asset.file : await shrink(asset.file);
    if (!logo) type = "image/jpeg";
  } else {
    body = await new File(asset.uri).bytes();
  }
  await request("POST", `/api/app/profile/image?kind=${kind}&type=${encodeURIComponent(type)}`, body, 60_000);
  return true;
}
