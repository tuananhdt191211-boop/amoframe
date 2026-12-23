# Handwritten letters (Thiệp thư tay)

Owner request (December 2026): handwritten-letter cards for many occasions, not only weddings, 5–7 themes with 120–250 designs each. They are free, with no watermark or plan limit, and have nothing to do with `Wedding` or `PLANS`.

- **Routes:** `/cards` (all themes), `/cards/[theme]` (gallery, filter by artwork and paper), `/cards/write/[id]` (editor, no login needed to write; login only to save, the draft survives signup in the browser), `/letter/[slug]` (what the recipient opens: envelope, wax seal, then the handwriting), `/dashboard/cards` + `[id]` (the user's letters). Letters are VI only; the UI around them is bilingual.
- **Catalogue** (`src/cards/catalog.ts`): 7 themes × 12 artworks × 15 papers = 180 designs per theme, 1.260 in all. Every (artwork, paper) pair is unique; palette, handwriting, title pose and sample letter rotate over them. Ids look like `giang-sinh.canh-thong.khung` and are stored in `LetterCard.templateId`: **never rename a theme, artwork or paper key**. An unknown id falls back to the first design.
- **Letters** (`src/cards/letters/*.ts`): 30 written letters per theme, reused across its designs. Titles are unique inside a theme (`tests/letter-cards.test.ts`).
- **One component** (`LetterCard`): thumbnails, live preview and the recipient's page render the same thing, sized in container units (`1em` = 1% of the card width). Never use `px` or viewport units in `cards.css`. Styles are prefixed `tl-*` (letter) and `lo-*` (opening). Check a changed paper with garland art, corner art and a long letter: art must not touch the title.
- **Fonts** (`src/cards/fonts.ts`): only handwriting fonts with full Vietnamese marks. They load on card pages only.
- **Art:** `public/thiep-tay/*.webp`, made by `scripts/gen-letter-art.py` (sources and licence in `CREDITS.md` there). Cached 30 days, so a changed picture needs a new file name.
- **Data** (`src/lib/letter-cards.ts`, `src/app/actions/letter-cards.ts`): `getPublicLetter` is cached under `letterTag(slug)`; every save or delete calls `updateTag`. Slugs are random (no names), pages are `noindex`, a blocked author's letters disappear. Limits: `LIMITS` per field, `MAX_LETTERS` per user.
- **Share image:** `public/og/thiep-tay.jpg` is one generic picture (never the letter's text); regenerate with `node scripts/gen-letter-og.mjs`.
