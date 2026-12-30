# 16 — M11 Reconciliation: Implementation Record

**Status:** Implemented, tested, documented. Builds on M05 (ledger),
M07 (payments) and M10 (`15_M10_Admin_Operations_Access_Control_Implementation.md`,
whose roles and audit/masking conventions this module reuses rather than
duplicating) — no changes to financial-core's exported surface.

**Scope (Phase G brief, reconciliation section, 13 named items):** Internal
ledger reconciliation. Provider statement import. Bank statement import.
Matching rules. Reference matching. Amount matching. Currency matching.
Date tolerance. Unmatched transaction queue. Duplicate statement detection.
Exception investigation. Resolution history. Reconciliation reports.

---

## 1. Data model

### `constants/reconciliation.js`

```js
RECONCILIATION_SOURCE = { PROVIDER_STATEMENT: 'provider_statement', BANK_STATEMENT: 'bank_statement' }
RECONCILIATION_BATCH_STATUS = { PROCESSING: 'processing', COMPLETED: 'completed', FAILED: 'failed' }
RECONCILIATION_RECORD_STATUS = { UNMATCHED, MATCHED, EXCEPTION, DUPLICATE, RESOLVED, IGNORED }
RECONCILIATION_MATCH_RULE = { EXACT_REFERENCE: 'exact_reference', AMOUNT_CURRENCY_DATE_TOLERANCE: 'amount_currency_date_tolerance', MANUAL: 'manual' }
RECONCILIATION_RESOLUTION_TYPE = { MANUAL_MATCH, WRITE_OFF, DUPLICATE_IGNORED, ESCALATED_TO_PROVIDER }
DEFAULT_DATE_TOLERANCE_DAYS = 2
```

### `models/reconciliationBatch.model.js`

One document per statement import:
`{source, providerName, fileName, checksum (sha256 of raw file content),
importedByUserId, correlationId, status, errorMessage, rowCount,
matchedCount, unmatchedCount, exceptionCount, duplicateCount}` +
timestamps. The checksum is the whole-batch duplicate-detection key (§4).

### `models/reconciliationRecord.model.js`

One document per imported statement row:
`{batchId, source, providerName, externalReference, amountMinor, currency,
valueDate, description, rawRow (Mixed, the original parsed row verbatim),
status, matchedPaymentId, matchRuleApplied, matchConfidence, matchNote,
investigationNotes: [{byUserId, note, createdAt}], resolution:
{resolutionType, note, resolvedByUserId, resolvedAt}}` + timestamps.

---

## 2. Statement import (provider + bank)

Both "Provider statement import" and "Bank statement import" (brief items)
are the same code path, distinguished only by the `source` field
(`provider_statement` vs `bank_statement`) — there is nothing structurally
different between a mobile-money provider's settlement file and a bank
statement for reconciliation purposes; both are CSV rows of
reference/amount/currency/date to match against Beelapay's own payment
records.

`POST /admin/reconciliation/batches` (`FINANCE_OPERATOR_ROLES`) accepts
`{source, providerName, fileName, csvContent}`. `parseCsv` is a
dependency-free parser requiring header columns
`reference,amount,currency,date[,description]` (minimal and explicit,
rather than pulling in a CSV library for a well-defined, narrow input
format). Each row becomes one `ReconciliationRecord`, then is run through
`matchRecord` (§3) and, if not matched, checked for per-row duplication
(§4).

---

## 3. Matching rules

`matchRecord(record)` implements all four brief-named matching dimensions
(reference, amount, currency, date tolerance) in a strict priority order,
never guessing between equally-plausible candidates:

1. **Exact reference match** — look up `Payment` documents (filtered to
   `EXTERNAL_PAYMENT_RAILS`, i.e. payments that could plausibly appear on
   an external statement at all) whose provider reference equals the
   statement row's `externalReference`.
   - Exactly one candidate: re-verify **amount and currency** against that
     same candidate. If they match, status → `matched`,
     `matchRuleApplied: exact_reference`, `matchConfidence: 1.0`. If they
     differ, status → `exception` with a note explaining the mismatch —
     a reference match that disagrees on amount/currency is a red flag,
     not a match to wave through.
   - More than one candidate (a reused/ambiguous reference): status →
     `exception`, never a forced pick.
2. **Fallback: amount + currency + date-tolerance match** — only tried
   when no reference match was found. Looks up `SETTLED` external-rail
   payments matching `amountMinor` + `currency` within
   `DEFAULT_DATE_TOLERANCE_DAYS` (2) of the statement row's `valueDate`.
   - Exactly one candidate: status → `matched`,
     `matchRuleApplied: amount_currency_date_tolerance`,
     `matchConfidence: 0.7` (lower confidence than an exact reference
     match, surfaced to the reviewer).
   - Zero or multiple candidates: status stays `unmatched` (zero) or
     becomes `exception` (multiple ambiguous candidates) respectively.

No row is ever force-matched when there is genuine ambiguity; ambiguity
always produces an `exception` for a human to resolve (§5), never a
silent best-guess.

---

## 4. Duplicate statement detection

Two distinct duplicate checks, both brief items:

- **Whole-batch duplicate** — `importStatement` computes a sha256
  `checksum` of the raw uploaded content before parsing. If a prior batch
  (any source/provider) has the same checksum, the import is rejected
  outright with `409 Conflict` (`ApiError.conflict`) — the same file
  cannot be imported twice.
- **Per-row duplicate across batches** — independently of the whole-batch
  check, each row is looked up by `{providerName, externalReference,
  amountMinor}` against records from *other* batches. A hit marks that row
  `duplicate` (and skips matching for it) — covers the case where a
  provider re-sends an overlapping statement window rather than the exact
  same file.

---

## 5. Exception investigation, resolution, and history

- `POST /admin/reconciliation/records/:recordId/notes` (`LEDGER_VIEWER_ROLES`
  — any viewer, not just an operator, may add an investigation note) appends
  `{byUserId, note, createdAt}` to `investigationNotes`.
- `POST /admin/reconciliation/records/:recordId/resolve`
  (`FINANCE_OPERATOR_ROLES`) with `{resolutionType, note, paymentId?}`:
  - `manual_match` — status → `matched`, links `matchedPaymentId` (the
    `paymentId` supplied) — a human-confirmed match for a row the
    automatic rules couldn't place.
  - `write_off` / `duplicate_ignored` / `escalated_to_provider` — status →
    `resolved`, recording which of these the reviewer chose.
  - A record already `matched`, `duplicate`-processed, or previously
    `resolved` rejects a second resolve attempt with `409` — resolution is
    one-way, preserving an honest **resolution history** (brief item):
    the `resolution` sub-document is never silently overwritten.
- **Unmatched transaction queue** and the **exception queue** (both brief
  items) are the same endpoint,
  `GET /admin/reconciliation/records?status=unmatched` /
  `?status=exception` (`LEDGER_VIEWER_ROLES`) — a status filter on the one
  records-listing endpoint, rather than two separate endpoints for what is
  structurally the same list.

---

## 6. Reconciliation reports

`GET /admin/reconciliation/reports?providerName=&from=&to=`
(`LEDGER_VIEWER_ROLES`) returns per-provider aggregate counts and volumes
(matched/unmatched/exception/duplicate counts, matched volume) over the
given date range — the brief's "reconciliation reports" item. This reuses
the same `ReconciliationRecord` collection the queue/investigation flow
already populates rather than a separate reporting store, and doubles as
the role-gated reporting export referenced in the M10 audit brief item
(doc 15, §2): any caller in `LEDGER_VIEWER_ROLES` can pull this structured
JSON for their own export tooling.

---

## 7. Internal ledger reconciliation

Brief item, distinct from the statement-import reconciliation above: a
check that Beelapay's **own** cached wallet balances still agree with what
the ledger's journal history recomputes. Rather than building a second,
parallel ledger-verification mechanism, `internalLedgerReconciliationSummary()`
iterates every `Wallet` and calls the **pre-existing** M05
`ledgerAdminService.reconcileWallet(walletId)` (itself a thin wrapper over
financial-core's `postingService.reconcileAccount`, TDR-001's approved
sole money-movement authority) for each one, collecting only the wallets
where `report.matches === false` — an explicit, confirmed mismatch.

**A real bug was caught and fixed here during implementation, before it
reached a test failure:** `reconcileAccount`'s return shape is
`{..., cachedLedgerMinorUnits, recomputedLedgerMinorUnits, matches:
cachedLedgerMinorUnits === null ? null : recomputed === cached}` — i.e.
`matches` is `null`, not `false`, when a wallet has no cached balance yet
(nothing to compare against). An initial `if (!report.matches)` check
would have incorrectly flagged every such wallet as a mismatch. Fixed to
`if (report.matches === false)`, with a comment explaining the distinction,
confirmed against `reconcileAccount`'s actual return shape before writing
the surrounding code.

`GET /admin/reconciliation/internal-ledger` (`LEDGER_VIEWER_ROLES`) exposes
this summary.

---

## 8. Endpoints summary

| Method & path | Roles | Purpose |
|---|---|---|
| `POST /admin/reconciliation/batches` | FINANCE_OPERATOR | Import a provider or bank statement CSV |
| `GET /admin/reconciliation/batches` | LEDGER_VIEWER | List batches (filter by source/providerName) |
| `GET /admin/reconciliation/batches/:batchId` | LEDGER_VIEWER | Inspect one batch |
| `GET /admin/reconciliation/records` | LEDGER_VIEWER | List records (filter by batchId/status/providerName) — unmatched + exception queues |
| `GET /admin/reconciliation/records/:recordId` | LEDGER_VIEWER | Inspect one record |
| `POST /admin/reconciliation/records/:recordId/notes` | LEDGER_VIEWER | Add investigation note |
| `POST /admin/reconciliation/records/:recordId/resolve` | FINANCE_OPERATOR | Resolve (manual match / write-off / duplicate-ignored / escalated) |
| `GET /admin/reconciliation/reports` | LEDGER_VIEWER | Per-provider aggregate report |
| `GET /admin/reconciliation/internal-ledger` | LEDGER_VIEWER | Internal ledger-vs-cache mismatch summary |

---

## 9. A fake-test-collection default-values bug (general lesson)

`ReconciliationRecord.create({...})` inside `importStatement` originally
relied on the Mongoose schema's `default: []` for `investigationNotes` and
implicit `null` for `resolution`, omitting them from the `.create()` call.
The in-memory `createFakeCollection()` test fake (used across this entire
project's backend tests, not specific to reconciliation) does **not**
apply Mongoose schema defaults — it stores exactly what is passed to
`.create()`. This caused `addInvestigationNote`'s
`[...record.investigationNotes, newNote]` spread to throw
`TypeError: record.investigationNotes is not iterable` the first time a
note was added to a freshly-imported record. Fixed by explicitly passing
`investigationNotes: [], resolution: null` in the `.create()` call. Noted
here because it is a recurring hazard for any future model touched by this
test fake: any field a service relies on existing by default must be set
explicitly at creation time in code, not left to the schema.

---

## 10. Testing

Covered inside `api/tests/adminOps.test.js` (alongside the M10 tests —
see doc 15, §7): exact-reference match; amount+date-tolerance fallback
match; ambiguous-candidates exception; reference-match-with-currency-
mismatch exception; a genuinely unmatched row; the unmatched queue via
status filter; whole-batch duplicate 409; per-row duplicate across
batches; investigation note + manual-match resolve + write-off resolve +
double-resolve 409; the reconciliation report; the internal-ledger
summary; malformed CSV and unknown-source 400s. Full backend suite:
**122/122 passing**, lint clean.

---

## 11. Web UI

`AdminReconciliationPage.jsx` (`client/src/features/admin`): an import
form (source/provider/file-upload-or-paste-CSV, read client-side via
`FileReader`), a clickable imported-batches table that filters the records
table below it, a status-filterable records table with a per-record
investigation-note input and (for `FINANCE_OPERATOR_ROLES`) a resolve form
(`resolutionType` select, a conditional `paymentId` input shown only for
`manual_match`, a note input), a per-provider reconciliation-report table,
and an internal-ledger-reconciliation panel (button + mismatch table).
Gated to `LEDGER_VIEWER_ROLES` for viewing, `FINANCE_OPERATOR_ROLES` for
resolving. Verified alongside the rest of the M10 web work: lint clean,
existing component tests pass, build succeeds (doc 15, §8).
