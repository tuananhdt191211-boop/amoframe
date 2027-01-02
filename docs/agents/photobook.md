# Couple photobook (retired)

Removed on the owner's request (1 January 2027: "bỏ chức năng photobook đi"). Do not add it back to menus, the landing page or the sitemap. New books cannot be made or edited.

**Books saved before that stay.** The owner did not ask to delete customers' books, so the tables (`Photobook`, `PhotobookPhoto`) and the photo files (key `book/{userId}/…`) are untouched. Ask before dropping them.

- **What still works:** `/book/[slug]` (the link already sent to the recipient) and `/dashboard/photobook` (the user views, copies the link of or deletes their books). The list is in no menu; `/dashboard/account` links to it only for users who have a book.
- **Redirects** (`next.config.ts`): `/photobook` and `/photobook/make/*` go to `/cards`, `/dashboard/photobook/[id]` to the list.
- **Drawing** (`src/photobook`): `BookPage` draws one face in `em` = 1% of the page width; `BookReader` paints the whole book from one number `pos`. **Never rename a design, color or layout key** in `designs.ts`: saved books store them.
- **Data** (`src/lib/photobooks.ts`): stored rows go through `cleanBook` before drawing. `getPublicBook` is cached under `bookTag(slug)`; deleting a book or changing a library track calls `updateTag`.
- Photos uploaded but never put in a book have `bookId` null; nothing prunes them any more.
- **Privacy:** slugs are random, pages are `noindex`, the share image (`public/og/photobook.jpg`) never shows names or photos.
