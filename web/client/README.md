# BeelaPay on the web

One project with two parts, built together and served from one address:

| Folder | What it is | Address |
|---|---|---|
| `src/website` | Public website, turned into static HTML at build time so it loads fast and search engines can read it | `/` |
| the rest of `src` | Web app for customers and shops, and the administration area for staff | `/app` and `/admin` |

```bash
npm run dev:web      # from the web folder: http://localhost:5173
npm run build:web    # writes client/dist
```

The API must be running for anything beyond the website. Requests to `/api` are passed on to
`http://localhost:4000` in development, and by `nginx.conf` on a server.

- **Website pages** are in `src/website/pages`. `src/website/routes.jsx` lists each with its search title and
  description. `prerender.js` and the sitemap use that list.
- **Demo:** `VITE_DEMO=true npm run dev` runs everything with sample data and no server. Its code is in `src/demo`, and a
  normal build leaves it out. `../documentation/24_Prototype.md` lists the screens that exist only there.
- **Pictures of the app** in `src/website/screens` are screenshots. After changing the phone app, run
  `../scripts/build-app-preview.sh` and `node ../scripts/take-app-pictures.cjs`.
- **Settings** are in `.env.example`. They are fixed at build time.
- **Launch day:** build with `VITE_LAUNCHED=true`. "Get early access" becomes "Open an account" and the
  not-open-yet wording goes away.
- **Store buttons:** set `VITE_ANDROID_APP_URL` and `VITE_IPHONE_APP_URL` once the app is in the stores. The badges are
  the stores' own artwork, so don't redraw them.
- **Website editor** (demo only): it reads the pages themselves, so new pages and sections are editable without extra
  work. `src/demo/editableJsx.jsx` explains how. A normal build leaves it out.
- **\*247# demo** (`src/website/components/ussdDemo.js`) runs in the page. Keep its wording in step with
  `api/src/modules/ussd/ussdFlows.js`.
- **Administration** screens are in `src/features/admin`. The menu follows the person's roles
  (`staffRoles.js`), but the API is what enforces them.
- **Forms** use the same Zod schemas as the API (`@beelapay/api-contracts`).

Before launch: replace the draft privacy and terms pages with approved text, confirm the prices on the fees
page, and set the support phone.

Known trade-off: the refresh token is kept in `localStorage`, which any script on the page could read. The
stronger option is an httpOnly cookie set by the API. The website and the app now share an address, so keep
third-party scripts off the website.
