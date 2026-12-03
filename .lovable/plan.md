# Internal portal redesign (after sign-in only)

Inspired by the "Number 4" finance dashboard, adapted to the white / light-grey look with navy accents.

## Not touched
- Sign-in page, password reset page and customer signing page.
- Database, records, staff accounts, sign-in process, loan calculations, payments, statements and agreement documents (screen, print and PDF).

## What changes

**1. Shared portal frame** (sidebar, top bar)
- Light sidebar with navy active state, "Main menu" / "Preferences" groups like the reference, logo on top, logout at the bottom.
- Top bar: date pill, search box, notification bell, staff name and role.
- Only existing pages stay in the menu.

**2. Shared building blocks** (used by every internal page)
- Page headers, panels, summary cards, tables, filters, search bars and buttons get the new style: soft borders, subtle shadows, consistent spacing, rounded corners and tidier table headers.
- Because every page uses these, customers, loans, repayments, statements, reports and staff pages update together without changes to how they work.

**3. Dashboard**
- Photographic header (modern corporate/architectural photo with soft navy overlay) showing welcome, staff name, date and unread notifications.
- Quick actions row: new customer, new loan, record repayment, statements, reports.
- Summary cards: outstanding loan book, active loans, customers, overdue accounts, collections this month.
- Existing performance charts restyled; recent transactions table restyled.
- All figures keep coming from the live database.

**4. Mobile and tablet**
- Sidebar becomes a slide-out menu, cards stack, tables scroll sideways.

## Technical details
- Files: `src/components/app/AppShell.tsx`, `src/components/app/kit.tsx`, `src/routes/_authenticated/dashboard.tsx`, light tokens in `src/styles.css` (sidebar tokens only; statement tokens untouched), plus small class tweaks on list pages' filter bars if needed.
- Header photo: generated image uploaded as a Lovable asset.
- `src/routes/auth.tsx`, `reset-password.tsx`, `sign/$token.tsx`, `statement-pdf.ts`, `agreement-pdf.ts` and all queries remain unchanged.
