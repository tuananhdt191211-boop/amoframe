"use client";

import { useEffect } from "react";

/**
 * Tối ưu cảm giác cuộn mượt và tương tác cảm ứng trên điện thoại cho toàn bộ màn hình game
 * (Kho nguyên liệu, Thực đơn, Chợ đổi, Trang trí, Bạn bè, Phố Ẩm Thực).
 * Tự gắn class lên <html> khi vào game và gỡ sạch khi rời trang.
 */
export function MobileScrollPolish() {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("nha-hang-game");
    return () => {
      html.classList.remove("nha-hang-game");
    };
  }, []);

  return (
    <style>{`
      html.nha-hang-game,
      html.nha-hang-game body {
        overscroll-behavior: none;
        -webkit-tap-highlight-color: transparent;
      }

      /* Nút bấm phản hồi tức thì trên điện thoại, bỏ độ trễ double-tap zoom */
      html.nha-hang-game button,
      html.nha-hang-game a,
      html.nha-hang-game [role="button"] {
        touch-action: manipulation;
      }

      /* Cuộn dọc & ngang mượt, không kéo tuột trang nền / pull-to-refresh trên iOS & Android */
      html.nha-hang-game .overflow-y-auto,
      html.nha-hang-game .overflow-auto {
        -webkit-overflow-scrolling: touch;
        overscroll-behavior-y: contain;
        scroll-behavior: smooth;
        touch-action: pan-y;
      }

      html.nha-hang-game .overflow-x-auto {
        -webkit-overflow-scrolling: touch;
        overscroll-behavior-x: contain;
        scroll-behavior: smooth;
        touch-action: pan-x;
      }

      /* Thanh cuộn mảnh, gọn trên máy tính */
      html.nha-hang-game .overflow-y-auto::-webkit-scrollbar,
      html.nha-hang-game .overflow-x-auto::-webkit-scrollbar,
      html.nha-hang-game .overflow-auto::-webkit-scrollbar {
        width: 6px;
        height: 6px;
      }
      html.nha-hang-game .overflow-y-auto::-webkit-scrollbar-track,
      html.nha-hang-game .overflow-x-auto::-webkit-scrollbar-track,
      html.nha-hang-game .overflow-auto::-webkit-scrollbar-track {
        background: transparent;
      }
      html.nha-hang-game .overflow-y-auto::-webkit-scrollbar-thumb,
      html.nha-hang-game .overflow-x-auto::-webkit-scrollbar-thumb,
      html.nha-hang-game .overflow-auto::-webkit-scrollbar-thumb {
        background: rgba(146, 64, 14, 0.28);
        border-radius: 9999px;
      }
      html.nha-hang-game .overflow-y-auto::-webkit-scrollbar-thumb:hover,
      html.nha-hang-game .overflow-x-auto::-webkit-scrollbar-thumb:hover {
        background: rgba(146, 64, 14, 0.48);
      }

      /* Ẩn thanh cuộn riêng cho dải pill / kệ chọn ngang */
      .no-scrollbar {
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .no-scrollbar::-webkit-scrollbar {
        display: none;
      }

      /* Chế độ màn hình cảm ứng (điện thoại / máy tính bảng) */
      @media (pointer: coarse) {
        html.nha-hang-game .overflow-y-auto,
        html.nha-hang-game .overflow-x-auto,
        html.nha-hang-game .overflow-auto {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        html.nha-hang-game .overflow-y-auto::-webkit-scrollbar,
        html.nha-hang-game .overflow-x-auto::-webkit-scrollbar,
        html.nha-hang-game .overflow-auto::-webkit-scrollbar {
          display: none;
        }
      }

      /* Tôn trọng vùng an toàn (Dynamic Island / Home bar) trên điện thoại */
      @media (max-width: 640px) {
        html.nha-hang-game .overflow-y-auto {
          padding-bottom: max(0.75rem, env(safe-area-inset-bottom));
        }
      }
    `}</style>
  );
}
