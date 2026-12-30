# MVP Functional Specification
## Beelapay South Sudan MVP — Phase 1

Scope: the 18 modules listed in the PRD (Section 2). Each functional area below lists concrete behaviors, states, and edge cases, tagged P0/P1/P2 per the brief's instruction.

---

## 1. Identity & Customer (M01) — P0

- Register via mobile app or USSD. Required fields: legal name, phone (primary identifier), optional email, residence country, nationality, preferred language.
- Authentication: password + OTP for app; PIN for USSD; MFA required for any "master"-level sensitive operation (adding an attached user, raising a limit, changing payout destination).
- Device binding: each login records a device fingerprint; a new/unrecognized device triggers a step-up verification (OTP) and a risk event.
- Session lifecycle: short-lived access token + refresh token rotation (JWT, per brief); USSD sessions are PIN-scoped and time-boxed.
- Customer status lifecycle: `pending → active → restricted → suspended → closed`. State transitions are logged (who, when, why) for audit.
- Account recovery: PIN reset via verified channel (SMS OTP to registered number); master-level recovery requires an additional verification step.
- **P1:** social/biometric login, WhatsApp channel.

## 2. KYC/KYB & Compliance (M02) — P0

- KYC tiers gate transaction limits (e.g. Tier 0 = phone-verified only, low limit; Tier 1 = ID + selfie verified, standard limit).
- Flow: submit ID document + selfie → **sandboxed KYC provider adapter** returns a mock verification result (approved/rejected/manual-review) → case created for manual-review outcomes.
- PEP/sanctions screening: **sandboxed screening adapter** returns a mock hit/no-hit result; a hit always routes to a compliance case, never auto-approved.
- Case management: alert → investigation → disposition, with full audit trail.
- KYB (merchant KYC) uses the same pipeline with business-specific fields (registration number, beneficial owner) — required before a merchant account can accept payments.
- **P1:** automated re-screening on a schedule; configurable KYC tiers per country (only South Sudan configured at MVP).

## 3. Family & Relationship Management (M03) — P0

- Master account can link up to a configurable number of attached accounts (default limit configurable via country config, not hardcoded).
- Attached account has its own private wallet; master has visibility into attached-account transaction history (not vice versa) per the approved permission model.
- Permission matrix per attached user: view, spend, transfer, receive, manage beneficiaries — assignable individually by the master.
- Daily/monthly spending limits and category/merchant restrictions enforced at authorization time (not just alerted after the fact).
- **P1/P2 (explicitly out of Phase 1):** family goals (education/healthcare/rent/emergency savings), scheduled allowances — both flagged as strategic extensions in the Technical Scope, not MVP.

## 4. Account & Wallet (M04) — P0

- Multi-currency wallet; MVP launches with SSP (South Sudanese Pound) as primary and USD as a secondary configured currency (exact currency list is a country-configuration value, not hardcoded, consistent with the Country Configuration Engine principle).
- Wallet states: available balance, pending balance, held balance, ledger balance — all four must be independently queryable and must reconcile (available = ledger − held − pending-debits).
- Wallet lifecycle: create → activate → (freeze/unfreeze) → close → archive. Freeze is an admin/compliance action, logged.
- Limits: per-transaction, daily, monthly, velocity (e.g. max N transfers/hour) — all configurable per country/KYC-tier.

## 5. Double-Entry Ledger (M05) — P0 (see `04_Financial_Ledger_Design.md` for full detail)

- Every financial movement posts balanced debit/credit journal rows.
- Immutable entries; corrections via compensating entries only.
- Transaction state machine: `initiated → authorized → posted → settled | failed → reversed | refunded | disputed`.
- Idempotency key required on every posting command; duplicate key with identical payload returns the original result (no double-post); duplicate key with different payload is rejected.
- Hard rule enforced at the data layer (per TDR-001): no module other than the Ledger Posting Service writes to ledger tables.

## 6. FX & Currency Engine (M06) — P0

- Quote generation: source rate (**mock/sandbox FX provider**, not a real rate feed) + configurable spread + fee → recipient amount + expiry timestamp.
- Rate lock: 30–60 seconds, configurable; a transfer confirmed after expiry re-quotes.
- Auto-conversion on cross-currency wallet-to-wallet transfer.
- FX gain/loss posted to a dedicated ledger account, never absorbed into a customer-facing balance silently.

## 7. Payment Orchestration (M07) — P0

- Payment intent → authorize → execute → status → cancel/refund, as a single state machine shared by all payment types (transfer, merchant payment, bill payment, payout).
- Retry policy for provider calls: exponential backoff, capped attempts, idempotency key carried through every retry.
- Callback verification: every inbound provider callback (payment confirmation, bank statement webhook) is signature-verified and checked against a replay-protection store (processed-callback-id ledger) before being acted on.

## 8. Merchant & E-Payments (M08) — P0

- Merchant onboarding requires KYB pass (Section 2).
- QR/merchant-code generation; customer scans → payment intent created against the merchant's settlement account.
- Merchant settlement: net of fees, posted on a configurable schedule (MVP: same-day settlement to merchant wallet; batch bank payout is P1).
- Basic merchant reporting: transaction list, daily summary.

## 9. USSD & SMS (M09) — P0

- `*247#` menu tree: Register → Check Balance → Transfer → Pay Merchant/Bill → Manage Beneficiary → Change PIN.
- Session state held server-side (keyed by MSISDN + session id), short TTL, PIN required to authorize any money-moving action.
- Explicit handling for poor/unstable connectivity: timeouts return a safe "transaction not confirmed, check balance before retrying" message rather than a silent failure; no double-posting on USSD retry (same idempotency mechanism as the API).
- SMS: OTP delivery, transaction confirmation, balance alerts — via a **sandboxed SMS gateway adapter**.

## 10. Bank / Rail Integrations — SSIPSS (M10) — P0

- Adapter pattern: `BankRailAdapter` interface with one concrete **sandbox/mock implementation** standing in for the real SSIPSS/bank connection until real credentials and certification are available.
- Inbound funding and outbound payout both modeled as provider calls through this adapter, with callback verification as in Section 7.

## 11. Bill Payments (M11) — P0

- Biller catalogue (configurable list; MVP ships with a small mock catalogue, e.g. 2–3 sample billers, clearly marked as placeholders).
- Inquiry (fetch amount due from **mock biller adapter**) → pay → receipt generation.

## 12. Beneficiary & Payouts (M12) — P0

- Save/manage beneficiaries (bank account, Beelapay wallet, mobile-money destination).
- Beneficiary verification state (verified/unverified) gates payout risk controls.

## 13. Notifications (M13) — P0

- Event-driven: ledger-posted, KYC-status-changed, OTP-requested, low-balance events publish to a notification worker that renders SMS/push templates.
- Delivery via sandboxed SMS/push adapters at MVP; provider swap is a configuration change, not a code change.

## 14. Reconciliation & Settlement (M21) — P0

- Daily job matches Beelapay ledger entries against (initially mock, later real) bank/provider statement files.
- Matched/unmatched/break states; unmatched entries route to a finance-ops exception queue in the admin portal.
- Reconciliation must be operational before any production launch decision (non-negotiable gate, per Milestone Plan Section 15).

## 15. Fraud & Risk — baseline (M24) — P0 (baseline only; advanced scoring is P1)

- Rule-based checks at authorization time: velocity (txn count/amount per window), new-device step-up, geography mismatch flag.
- Flag-and-hold, not auto-block, for ambiguous cases at MVP — routes to a manual review queue.
- **P1:** behavioral risk scoring, device-reputation service, automated case scoring.

## 16. Country Configuration Engine (M30) — P0

- A single `CountryConfig` document (South Sudan at MVP) parameterizes: supported currencies, KYC tiers and their limits, fee schedule keys (not real fee values), supported rails, language(s), USSD short code.
- Architecture principle enforced: adding a second country is a configuration record, not a code fork — even though only South Sudan ships in Phase 1.

## 17. Admin / Operations (M31) — P0

- Role-gated console (see `05_Security_Compliance_Roles_Permissions.md`): KYC/compliance case queue, reconciliation console, account/wallet controls (freeze/unfreeze/limit override with maker-checker for sensitive actions), basic audit log viewer.

## 18. Data Platform & Reporting — baseline (M32) — P0 (baseline); BI/warehouse — P1

- Operational reporting only at MVP: transaction volumes, active wallets, merchant counts, reconciliation break counts — generated from the operational databases directly.
- Analytical warehouse/lakehouse and executive BI are explicitly P1, deferred to later milestones per the Technical Scope.

---

## Cross-cutting MVP acceptance condition

Per the Milestone Plan's M2→M3 exit gate: "all critical South Sudan transaction journeys pass integration, financial, security and end-to-end testing," and the Non-Negotiable Quality Gates (Section 15 of the Milestone Plan) apply in full to this functional scope — no production money movement without a balanced ledger, all payment APIs idempotent, every transaction traceable via correlation ID, reconciliation operational pre-launch, and security testing a release blocker.
