# Couple photobook

Owner request (December 2026): "Làm thiệp couple như ảnh photobook". A flip-through photo book for any couple, separate from `Wedding`, `PLANS` and the handwritten letters. Free so far; the owner has not set a price.

**Nothing to do with weddings** (owner request, 24 December 2026: "nhớ là không liên quan gì đến phần thiệp cưới"). No wedding wording, no wedding photos (never `public/mau`), its own menu group, its own tables. The sample photos are drawn date scenes in `public/photobook`, made by `node scripts/gen-photobook-samples.mjs`.

- **Routes:** `/photobook` (12 designs, a working sample book in the hero), `/photobook/make/[design]` (editor; login only when uploading photos or saving, the draft survives signup in `sessionStorage`), `/book/[slug]` (what the recipient opens), `/dashboard/photobook` + `[id]` (the user's books).
- **Designs** (`src/photobook/designs.ts`): 12 designs × 3 colors, stored as `Photobook.designId` = `linen.be`. **Never rename a design, color or layout key.** A design = its own cover (`Cover` in `BookPage.tsx`, `cv-*` CSS), photo frame (`pb-f-*`), page background, two fonts and stickers.
- **Faces** (`facesOf` in `model.ts`): cover, endpaper, title, photo pages, (days counter when the count is odd), letter, endpaper, back. The count is always even because every leaf has two sides.
- **One component:** `BookPage` draws thumbnails, the editor and the reader, sized in `em` = 1% of the page width. Never use `px` or viewport units in `pb-*` / `cv-*` styles; only the reader (`bk-*`) uses them.
- **Reader** (`BookReader.tsx`): the whole book is a function of one number `pos`, painted straight to the DOM; dragging, buttons and auto-turn only change `pos`. Wide screens show spreads (`pos` = turned leaves), phones one page at a time (`pos` = face; even → odd turns the leaf, odd → even pans right). Only leaves near the current one render their photos. Pages turn as stiff boards on purpose (lay-flat photobook), so no curl.
- **Auto layout:** `arrange` puts each uploaded photo in exactly one spot by orientation; `MAX_PAGES` must fit `MAX_PHOTOS` (tested). The first upload replaces the sample book; later uploads append pages.
- **Data** (`src/lib/photobooks.ts`, `src/app/actions/photobooks.ts`): everything from the browser goes through `cleanBook(raw, ownedIds)`, which drops photos the user does not own, sample photos included. `getPublicBook` is cached under `bookTag(slug)`; every save, delete or library-track change calls `updateTag`. Photos (`PhotobookPhoto`, key `book/{userId}/…`) are uploaded unattached, attached by `saveBook`, deleted when removed from the tray, and pruned after 7 days if never saved.
- **Music:** one track from the shared library (`Track` with no wedding and no owner). It starts in the tap that opens the book.
- **Privacy:** slugs are random, pages are `noindex`, the share image (`public/og/photobook.jpg`, `node scripts/gen-photobook-og.mjs`) never shows the couple's names or photos.
