# The prototype: what works and what is design

The prototype shows the whole BeelaPay plan with sample data. People, companies, prices and figures in it are
made up. No bank, card issuer, insurer, lender, phone company or government has signed.

"Works" means the screen, the server and the database are built and tested, with test versions of outside
companies. "Design" means the screens and steps can be clicked through, and the server part is still to do.

| Area | Works | Design |
|---|---|---|
| Website | All pages, contact form, *247# try-out, app pictures and live app | Changing the pages from the website editor. The Google Play and App Store buttons go to the App page until the store addresses are set |
| Customer | Pound, dollar and family wallets, sending to people, banks and mobile money, exchange, QR payments, family limits, Anaya with interest and automatic saving, four cards, identity check, PIN and devices | Airtime, bills, school, health, government, travel, sending abroad, loans and credit score, insurance, growing money, savings group, farm, rewards, scheduled payments, money health, assistant, statements, problem reports |
| Shop | Business check, QR requests, sales, settlement, refund requests, reports | Invoices, payment links, stock, customers, staff, payroll, pay-outs, business loan, offers |
| Agent | | Cash in and out, new accounts, bills, float, earnings |
| Administration | Super admin and staff roles, all users, all activity, identity checks, shops, cards, payments, approvals, risk alerts, ledger, reconciliation, prices, banks, interest, website enquiries | Website editor, app content, messages, languages, bills and top-ups, agents, loans, insurance, families, remittance, farm, programmes, campaigns, disputes, fraud, payment routing, countries, treasury, revenue, partners, developer API, reports |
| Phone app | Welcome, sign-up with an SMS code and a PIN, log in, forgotten password, opening with a PIN, and the customer screens of the first column, on Android and iPhone | Everything in the second column, and the shop and agent sides |

## Where the code is

- `web/client/src/demo`: sample data, a stand-in for the server, and the screens that exist only as design.
  A normal build leaves this folder out.
- `mobile/lib/demo`: the same for the phone app. It is used when the app is built without `API_BASE_URL`.
- `web/prototype/index.html`: the page with the tabs around it all.

## Turning a design screen into a working one

1. Agree on the rules: prices, limits, who may do it, which outside company provides it.
2. Build the server part in `web/api/src/modules`, with tests.
3. Move the screen from `src/demo` to `src/features` and connect it, on the web and in the app.

Loans, insurance, investments, agents, remittance and each new country also need a licence or a licensed partner.

## Building it

| What | How |
|---|---|
| Prototype for any web space | `./scripts/build-prototype.sh` in `web`, then upload `web/prototype/dist` |
| Live server showing sample data | `VITE_DEMO=true` in `web/infrastructure/deploy/.env` |
| Phone app with sample data | `flutter build apk` in `mobile`, without `API_BASE_URL` |
| Phone app in the browser again, after a change | `./scripts/build-app-preview.sh`, then `node scripts/take-app-pictures.cjs` |
