# 21. UI/UX Redesign — Premium International Fintech Visual Pass

Role for this phase: Principal Product Designer + Senior Frontend/Mobile
Engineer. **Scope**: a visual/UX redesign of the existing Beelapay web PWA
and Flutter mobile app — not a rebuild. No API integration, authentication
flow, financial calculation, route, or business-logic call site was
changed anywhere in this phase; every edit is additive presentation on top
of the same data fetching, mutations, and validation that were already
there, verified by the full regression run in §7.

## 1. Direction

Dark navy + clean white surfaces, emerald/teal financial accents — the
same direction set in Phase I's `design-tokens.js`, extended rather than
replaced:

- **New gradient tokens** (`gradients` in `packages/shared/src/design-tokens.js`):
  a signature hero gradient and four wallet-card gradient variants, so a
  customer with several wallets can tell them apart by surface, never by
  color-coding status.
- **New elevation tiers** (`flat`/`raised`/`walletCard` alongside the
  existing `card`/`overlay`) and **motion tokens** (duration/easing), wired
  into Tailwind as `shadow-*`, `duration-*`, and keyframe-based `animate-*`
  utilities (`fade-in`, `slide-up`, `scale-in`, `shimmer`).
- **A real bug fixed in the token set**: the `ink` color scale only ever
  defined the 300/500/700/900 steps, but `border-ink-100` had already been
  used across ~20 existing pages since Phase I — Tailwind silently
  generates no CSS for an undefined color step, so every one of those
  hairline dividers was rendering with no border at all. Adding `ink.100`/
  `ink.200` (caught because the production build fails loudly on an
  unresolvable class inside a `@apply` block, where a plain JSX
  `className` string would not) fixed every existing call site at once.

## 2. New shared web components (`client/src/components/`)

| Component | Purpose |
|---|---|
| `WalletCard.jsx` | The premium gradient wallet card — currency, status badge, tabular balance figure, a balance-hide toggle. Purely presentational: takes already-fetched `wallet`/`balanceMinor` props. |
| `Badge.jsx` | One shared status→tone mapping (`active`/`settled`/`approved` → success; `pending`/`under_review` → warning; `failed`/`rejected` → danger, etc.), replacing ~8 separate ad-hoc `STATUS_TONE`/`STATUS_STYLES` maps that had drifted slightly from each other across pages. |
| `Skeleton.jsx` | `SkeletonLine`, `SkeletonCircle`, `SkeletonWalletCard`, `SkeletonStatCard`, `SkeletonTable`, `SkeletonCardGrid` — real skeleton loaders (redesign brief item), replacing bare spinners or blank screens on data-heavy pages. |
| `Sparkline.jsx` | Zero-dependency inline SVG line chart and horizontal bar chart — "clear financial charts" without adding a charting library; renders only numbers the backend already returned. |
| `PageHeader.jsx` | Consistent title/description/actions header, replacing ~15 slightly different hand-rolled `<h1>` blocks. |
| `States.jsx` (`SuccessState`, added) | A full confirmation-screen primitive, shown only once a financial action has actually settled (never optimistically) — used on the Transfers and Currency Exchange pages. |

`StatCard`, `Button`, and `DataTable` were extended (not replaced): `Button`
gained `ghost`/`danger` variants and a `size` prop while keeping its
existing `variant`/`loading` API and passing its own existing test
unchanged; `StatCard` gained optional `icon`/`sparkline`/`loading` props;
`DataTable`'s loading branch now renders real skeleton rows behind an
unchanged, still-tested `role="status"` live region instead of a bare
spinner.

## 3. Navigation

`AppShell.jsx` gained a **modern bottom tab bar** for the `lg:hidden`
breakpoint (redesign brief: "Modern bottom navigation on mobile") —
Dashboard / Wallets / Transfer / History plus a "More" tab that opens the
existing drawer, which remains the complete navigation surface (every
customer/merchant/admin route). The desktop sidebar is unchanged in
structure, reskinned with a two-tone logo mark and an avatar-initials
header element.

On the Flutter side, a bottom navigation bar already existed from an
earlier phase (`app_router.dart`) and was left in place; the theme and
widget-library changes below are the mobile counterpart of the web
changes.

## 4. Screens redesigned

Every item the brief named was touched. Business logic, API calls, and
validation are unchanged in all of them — only layout, componentry, and
new loading/empty/error/confirmation treatment:

1. **Customer dashboard** (`DashboardPage.jsx`) — quick-actions row, a
   premium wallet-card grid (replacing the plain `StatCard` grid),
   skeleton loading, a recent-activity list with `Badge`, and a KYC
   upsell banner.
2. **Wallet cards** — `WalletCard` used on the dashboard, `WalletListPage`,
   and as a hero card on `WalletDetailPage`.
3. **Currency selection** (`FxPage.jsx`) — a swap button between
   from/to currency selects, `Badge` for quote status, a `SuccessState`
   confirmation on conversion.
4. **Transfer flow** (`PaymentsPage.jsx`) — a genuine confirmation screen
   (`SuccessState`) shown once a payment is actually confirmed `settled`
   by the backend (gated on the existing mutation's own success callback,
   not shown optimistically), `Badge` for payment status.
5. **Transaction history** (`TransactionHistoryPage.jsx`, `DataTable.jsx`)
   — skeleton rows, `Badge` status column.
6. **Family account screens** (`FamilyPage.jsx`) — member avatars,
   `Badge` for member status/role, skeleton loading.
7. **Merchant dashboard** (`MerchantDashboardPage.jsx`) — the settlement
   balance is now a premium gradient card; `Badge` for account/KYB status.
8. **Admin dashboard** (`AdminDashboardPage.jsx`) — skeleton metric cards,
   a `Sparkline` on the 14-day transaction trend, `Badge` for risk alerts.
9. **Financial reporting** (`MerchantReportsPage.jsx`) — a net-settlement
   trend `Sparkline` above the existing report table.
10. **Mobile navigation** — see §3.
11. **Onboarding** (`RegisterPage.jsx`) — a new shared `AuthLayout.jsx`
    (dark hero panel + trust points on larger screens, compact header on
    small screens) and a 2-step progress indicator for register→verify.
12. **Authentication and KYC** (`LoginPage.jsx`, `ForgotPasswordPage.jsx`,
    `KycPage.jsx`) — all three now use `AuthLayout`/`Badge`/`SuccessState`/
    `EmptyState` consistently; the password-reset "done" stage and the KYC
    "submitted" stage are now real confirmation screens instead of a plain
    paragraph.

## 5. Flutter mobile (`../mobile`)

Added to the shared widget library (`lib/core/widgets/beelapay_widgets.dart`,
the app's existing small design-system file from an earlier phase):

- `SkeletonBox` / `SkeletonListCard` / `SkeletonCardList` — shimmering
  loading placeholders (the app previously had only a bare
  `CircularProgressIndicator` via `LoadingView`).
- `WalletGradientCard` + `walletGradientForIndex()` — the mobile
  counterpart of the web `WalletCard`, now used on the dashboard's
  currency-breakdown list in place of a plain `SectionCard` row.
- `SuccessView` — the mobile counterpart of the web `SuccessState`,
  available for reuse (the Add Money screen already had its own
  hand-built settled/failed confirmation card from an earlier phase, which
  was left as-is rather than risked for a cosmetic swap this late in an
  unverifiable-by-build session).

`DashboardScreen` was updated to use `WalletGradientCard` (with a
per-wallet status chip and gradient rotation) and `SkeletonCardList`
instead of a full-page spinner during its initial load — otherwise
unchanged: the same `_load()` method, the same real FX-rate aggregation,
the same API calls.

**Not build-verified** — this sandbox still has no Flutter/Dart SDK,
Android SDK, or Xcode (the same limitation documented since Phase H and
reconfirmed in the Phase J audit). Every Dart change was written and
reviewed by hand against the existing file's own patterns (the new widgets
reuse exactly the same `StatusTone`/`toneForStatus`/`BeelapayColors`/
`BeelapayGradients`/`BeelapayRadii` the rest of the app already uses), and
checked for balanced braces/parens/brackets, but could not be run through
`flutter analyze`/`flutter test`/`flutter build` here. This must be done
on a machine with the real toolchain before being treated as shipped.

## 6. Accessibility & responsiveness

- Every new interactive element (balance-hide toggle, currency-swap
  button, bottom-nav items) has an `aria-label` or visible text.
  `aria-current="page"` styling on the bottom nav (via React Router's
  `NavLink`) is unchanged from the existing sidebar's pattern.
- Loading states keep an accessible `role="status"`/`aria-live="polite"`
  announcement even where the visual treatment changed from a spinner to
  skeleton rows (verified by `DataTable.test.jsx`'s existing assertion,
  which still passes unchanged).
- The redesign did not change any breakpoint strategy — the existing
  `sm`/`lg` Tailwind breakpoints are reused throughout; the bottom nav is
  the one new responsive behavior, shown only below `lg`.

## 7. Regression testing (actually executed this phase)

```
npm test --workspaces --if-present
  api              130/130 passed (unchanged — no backend file touched this phase)
  client                24/24 passed (unchanged — redesign did not change any tested component's public behavior)
  packages/shared          11/11 passed (unchanged)
  packages/financial-core  14/14 passed (unchanged — not touched this phase)
  TOTAL                   179/179 passed

npm run lint --workspace=api   → 0 problems
npm run lint --workspace=client   → 0 problems
npm run build --workspace=client  → succeeds, 245 modules, dist/manifest.webmanifest + dist/sw.js generated,
                                       11 precached app-shell entries (unchanged from Phase I's PWA contract)
```

One real, pre-existing bug was found and fixed as a side effect of this
pass: the missing `ink.100`/`ink.200` design tokens (§1) — caught because
`npm run build` fails loudly when a Tailwind `@apply` block in
`index.css` references an undefined color step, which is exactly how the
new `.bottom-nav` component class was authored. The fix is a token
addition, not a workaround, so every pre-existing `border-ink-100`
className across the app is now a real hairline border for the first time
rather than silently rendering as nothing.

No test assertion was changed to make it pass; no business logic, API
contract, route, or financial calculation was touched anywhere in this
phase.
