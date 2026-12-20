-- Slideshow: kịch bản sắp xếp slide và hiệu ứng chuyển cảnh mặc định
ALTER TABLE "Wedding" ADD COLUMN "slideshowSlides" JSONB,
ADD COLUMN "slideshowFx" TEXT NOT NULL DEFAULT 'auto';
