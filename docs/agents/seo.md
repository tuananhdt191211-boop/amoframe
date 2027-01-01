# SEO

Part of the project notes for Claude Code; the overview is in `CLAUDE.md` at the repo root.

- **Metadata:** public pages use `pageMeta({ title, description, path })` (`src/lib/seo.ts`): title, description, canonical and share tags from one place. Titles are Vietnamese only (no "VI · EN" pairs), lead with the words people search for, and the layout adds "| Amoframe". Home title and description live in `src/lib/site.ts`. Pages with an `/en` twin use `langAlternates` + `shareGraph`.
- **Canonical:** filters, sorting and search never make a new canonical. The one exception is `/vendors?muc=…&tinh=…`, which gets its own title and a sitemap line, only while at least one approved vendor exists there.
- **Structured data:** `<JsonLd graph={[…]}>` with the builders in `seo.ts` (landing: Organization, WebSite, plans, FAQ; templates: breadcrumb; style pages: list; blog: BlogPosting; vendors: LocalBusiness). Declare only what the page shows. Never put Google Maps ratings in `aggregateRating`. `ldJson` escapes `<`, because names and titles come from users.
- **Style pages:** `/templates/style/{category}`, text in `src/app/templates/styles.ts`; a new `Category` needs an entry there (TypeScript enforces it). They are in the sitemap.
- **Template gallery:** all cards are in the HTML so every link is crawlable; `TemplateFilters` hides the ones after `shown` with CSS and `TemplatesMore` raises it (`paging.ts`).
