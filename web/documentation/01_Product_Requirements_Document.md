# Product Requirements Document (PRD)
## Beelapay South Sudan MVP — Phase 1

**Source basis:** Beelapay Africa Master Technical Scope v1.0, Beelapay 12–15 Month Master Milestone Plan v2.0, Beelapay Project Commercial Proposal v1.0. This PRD scopes Phase 1 only, consistent with the brief's instruction not to implement all 33 modules in the first release.

---

## 1. Product Objective

Build a secure, multi-currency family-finance platform for the South Sudan market, consisting of:
- Customer mobile applications (Flutter, Android and iOS).
- Responsive web application / PWA (React).
- Merchant portal.
- Administrative and financial operations portal.
- Backend REST APIs (Node.js/Express).
- A secure, authoritative financial ledger (see TDR-001 for database architecture).
- Payment and integration architecture (bank/SSIPSS, MNO, FX).
- USSD/SMS-ready architecture for feature-phone access.

## 2. Phase 1 scope boundary

Per the Technical Scope's Phase table and the brief's explicit instruction, Phase 1 covers exactly the modules below. **Modules not listed here (M14–M20, M22–M23, M25–M29, M33, and the P1/P2 portions of M24/M32) are out of scope for this release** and are not to be built now.

| Module | Name | Priority |
|---|---|---|
| M01 | Identity & Customer | P0 |
| M02 | KYC/KYB & Compliance | P0 |
| M03 | Family & Relationship Management | P0 |
| M04 | Account & Wallet | P0 |
| M05 | Double-Entry Ledger | P0 |
| M06 | FX & Currency Engine | P0 |
| M07 | Payment Orchestration | P0 |
| M08 | Merchant & E-Payments | P0 |
| M09 | USSD & SMS | P0 |
| M10 | Bank / Rail Integrations (SSIPSS) | P0 |
| M11 | Bill Payments | P0 |
| M12 | Beneficiary & Payouts | P0 |
| M13 | Notifications | P0 |
| M21 | Reconciliation & Settlement | P0 |
| M24 | Fraud & Risk (baseline rules only) | P0 (baseline) / P1 (advanced) |
| M30 | Country Configuration Engine | P0 |
| M31 | Admin / Operations | P0 |
| M32 | Data Platform & Reporting (operational reporting only) | P0 (baseline) / P1 (BI/warehouse) |

This corresponds to Milestones M0–M3 of the Master Milestone Plan (Months 1–6): Mobilize & Architect → Financial Core → Payments, Channels & Commerce → South Sudan MVP Launch.

## 3. Target users / personas

- **Master account holder** — primary adult customer; owns a master wallet, can create and control attached (family) accounts, sets spending limits.
- **Attached user** — family member (e.g. dependent, spouse) linked to a master account with a private wallet visible to the master per permission rules.
- **Merchant** — business accepting Beelapay payments via QR/merchant code, with settlement to a merchant wallet.
- **USSD/feature-phone user** — customer without a smartphone, transacting via `*247#` menu flows.
- **Operations / compliance staff** — internal users who review KYC cases, investigate fraud alerts, manage reconciliation breaks and operate the admin console.
- **Finance operations** — reconcile ledger vs. bank/provider statements, manage exceptions.

## 4. Core user journeys (P0)

1. **Registration & KYC** — register via app or USSD → submit identity document + selfie (sandboxed KYC provider adapter) → verification state transitions (pending → verified/rejected) → account activation.
2. **Master/attached account setup** — master creates account, links an attached user, sets a daily/monthly spending limit and category restriction.
3. **Wallet funding** — fund wallet via supported in-scope rail (bank/SSIPSS adapter, sandboxed).
4. **Wallet-to-wallet transfer** — Beelapay-to-Beelapay internal transfer, ledger-posted, idempotent.
5. **Cross-currency transfer** — FX quote → rate lock (30–60s) → auto-conversion → ledger posting with FX gain/loss accounting.
6. **Bank payout** — outbound transfer to a supported bank/wallet destination via SSIPSS/bank adapter (sandboxed).
7. **Merchant payment** — customer scans merchant QR/code → payment authorized → merchant settlement entry posted.
8. **Bill payment** — select biller from catalogue → inquiry → pay → receipt.
9. **USSD journeys** — registration, balance check, transfer, payment, beneficiary management, PIN reset, all via `*247#`.
10. **Notifications** — SMS/push for transaction confirmations, OTPs, balance alerts.
11. **Reconciliation** — automated matching of ledger entries against provider/bank statements; exceptions routed to a finance-ops queue.
12. **Admin operations** — case management for KYC/compliance alerts, account/wallet controls (freeze/unfreeze), reconciliation console, basic reporting.

## 5. Explicit non-goals for Phase 1

- Lending, credit scoring, collections (M14–M16).
- Agent network, SME/Merchant OS beyond basic merchant acceptance (M17–M18).
- Cross-border corridors, diaspora finance, regional expansion / Kenya-Uganda country packs (M19–M20, M6/M7 milestones).
- Treasury/liquidity management, disputes/chargebacks case automation beyond basic flagging (M22–M23).
- Open API/partner platform, government/NGO disbursement, agriculture finance, insurance/wealth, financial intelligence (M25–M29).
- Entrepreneur Chat Room & Community Platform (M33) — explicitly scheduled for Milestone M8 (Months 12–15) in the approved Milestone Plan; not part of the South Sudan MVP.

## 6. Success criteria (from the Technical Scope's Phase 1 exit criteria)

- 10,000 active-wallet target.
- 100 active merchants.
- Core USSD journeys live and tested under poor/unstable connectivity.
- Financial reconciliation proven (ledger balances to zero unexplained imbalance).
- Licensing/regulatory submission work completed as required (tracked, not fabricated — see Section 8).

## 7. Constraints and compliance guardrails

- **No invented data.** This and all subsequent documents do not state actual bank credentials, specific provider API contracts, confirmed regulatory approvals, real fee schedules, real exchange rates, or an asserted licensing status. Wherever real provider or regulatory detail is required to make a design concrete, this package uses a named **sandbox/mock adapter** and flags the exact field that must be replaced with real data before go-live.
- **Ledger database** — pending TDR-001 approval, built on PostgreSQL per the recommended option; see `00_Technical_Decision_Record_Ledger_Database.md`.
- **Scope discipline** — any module outside the table in Section 2 is out of scope for this release regardless of how it is referenced elsewhere in the source documents.

## 8. Open items requiring real-world input before production launch (explicitly not fabricated here)

- Actual SSIPSS/bank integration credentials and certification requirements.
- Actual MNO/USSD gateway contract and short-code assignment.
- Actual KYC provider contract (e.g. a Smile Identity/Onfido-class vendor) and its live API credentials.
- Actual FX rate provider and real rate/fee schedule.
- Confirmed South Sudan regulatory/licensing status for e-money operation.

All of the above are represented in this package as named integration points with sandbox/mock adapters, so that engineering can proceed without being blocked on — or without the planning documents guessing at — these business/legal dependencies.
