-- Sổ tiền mừng: số chỉ vàng và tên món (vàng / quà)
ALTER TABLE "GiftEntry" ADD COLUMN "goldChi" DOUBLE PRECISION;
ALTER TABLE "GiftEntry" ADD COLUMN "item" TEXT;
