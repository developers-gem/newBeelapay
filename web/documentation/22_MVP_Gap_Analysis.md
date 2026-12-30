# MVP gap analysis

What is left to finish the MVP, measured against two documents:

- the **Strategic Platform Assessment** (v1.0, September 2026), section 16
  "What to build first" and the section 15 priorities
- the **MVP Functional Specification** (`02_MVP_Functional_Specification.md`)

Each finding was checked in the code, not taken from earlier status notes.

## Summary

The assessment's first release is: ledger, identity, wallet, payment
orchestration, KYC, risk, reconciliation, country engine, USSD, mobile and
merchant. Eight of these work against test providers. **Three are not
finished: KYC enforcement, risk checks and the country engine.** Bill payments,
which the specification marks P0, have not been started.

## Status of the first release

| Area | Status | What is missing |
|---|---|---|
| Ledger | Done | – |
| Identity | Done | New-device check (see Risk) |
| Wallet | Done | Statement download |
| Payment orchestration | Mostly done | Provider health and failover; real providers |
| **KYC** | **Partial** | Documents and review work, but the result is not enforced |
| **Risk** | **Partial** | Only a large-amount rule and a test watchlist |
| Reconciliation | Done | Runs by hand; the specification asks for a daily job |
| **Country engine** | **Partial** | A fixed file with currencies and default limits only |
| USSD | Done | Real gateway and short code; bill payment |
| Mobile | Android builds | iPhone project; store signing; push messages |
| Merchant | Done | Bank payout of the settlement balance (P1) |
| Website | Done in this phase | Final legal text, fees and contact details |

## Do first: needed before real customers

1. **Enforce KYC.** No wallet or payment code reads a customer's KYC status, so
   an unverified customer can send money up to the ordinary limits. Add tiers
   (phone verified: low limit; ID verified: standard limit) and check them on
   every payment.
2. **Add the baseline risk checks.** The specification asks for limits on how
   often someone pays, an extra code when signing in from a new device, and a
   flag for an unusual location. None exist. Flagged payments can use the
   review queue that is already there.
3. **Make the country engine real.** Move KYC tiers, limits, fees, payment
   rails, languages and the USSD code into one stored country record. Today
   fees and rails are constants in code. This is the assessment's top
   architectural priority, and items 1, 2 and 5 all need it.
4. **Track provider health.** Record success rate and response time per
   provider, stop offering one that is failing, and show it to operations.
   Automatic routing can wait until there are two providers for the same
   destination.
5. **Bill payments.** Biller list, look up the amount due, pay, receipt; app,
   web and USSD. Start with a test biller, as the specification says.

## Do next: small, and they complete what exists

6. Family limits on the web. They can be changed in the mobile app only.
7. Family category or shop restrictions (specified as P0, not started).
8. A scheduled daily reconciliation, with an alert when something does not match.
9. Statement download for customers and shops (PDF and CSV).
10. Low-balance alerts and push messages.
11. Languages. All text is English and written inside each screen. Move it to
    language files, then add Arabic, including right-to-left layout.

## Needs a decision or a contract, not code

- Licence and regulatory approval in South Sudan
- Agreements and test access: bank or SSIPSS, MoMo, m-GURUSH, SMS and USSD
  gateway, identity verification, exchange rates
- Payment limits, and real values for the placeholders in `23_Pricing_and_Card.md`: provider charges, banks and savings interest
- Whether Anaya savings need a deposit licence or a partner bank
- An issuing bank and card network for the four BeelaPay Cards, which run in the sandbox until then
- Approved privacy policy and customer terms
- Hosting, domain names, support phone and email, Play Store and Apple accounts

## Leave until after the MVP

The assessment warns against putting these in the first release.

| When | What |
|---|---|
| P1, right after launch | Family allowances and savings goals, agents (cash in and out), financial health view, SME tools (staff accounts, payroll, invoices), diaspora transfers |
| P2 | Credit marketplace, business API, government and NGO payments, insurance, farming finance, offline payments |
| P3 | Investments, AI assistant, wider marketplace |

Of these, **agents** deserve the earliest start. Without cash in and cash out,
people who are paid in cash have no way to put money into Beelapay.
