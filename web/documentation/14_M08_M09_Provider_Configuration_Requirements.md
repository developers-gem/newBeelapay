# 14 — M08/M09 Provider Configuration Requirements

Per the Phase F brief's explicit instruction ("Document provider-specific
configuration requirements separately"), this document is kept **separate**
from `13_M08_M09_Merchant_USSD_SMS_Implementation.md` and covers only what a
real integration would need — nothing here is implemented in this sandbox.
It mirrors the same purpose as `12_M07_Payment_Orchestration_Implementation.md`'s
own mock-provider sections, but written as a forward-looking configuration
checklist rather than an implementation record.

**Nothing in this document is connected to anything live.** Every item
below is a prerequisite for a *future* phase, not a description of current
behavior — current behavior is entirely mock/sandbox, as described in
document 13.

---

## 1. USSD gateway / telco aggregator integration

Beelapay's mock USSD endpoint (`POST /api/v1/ussd/session`) stands in for
what, in production, would be a callback **from** a telco or USSD
aggregator (e.g. Africa's Talking, a direct MNO short-code arrangement, or
a South-Sudan-specific MNO/aggregator) **to** Beelapay's backend, each time
a subscriber interacts with `*247#` on their handset.

### 1.1 What must be supplied before go-live

| Requirement | Detail |
|---|---|
| **Short/service code registration** | `*247#` must be registered with each participating MNO (or with an aggregator that already holds MNO agreements) — a regulatory/commercial process, not an engineering one. The code is hardcoded as `USSD_SERVICE_CODE` (`constants/ussd.js`) and would need updating if a different code is ultimately assigned. |
| **Aggregator account + API credentials** | A production account with the chosen aggregator (API key/secret or mutual-TLS client certificate, per the aggregator's own auth model). |
| **Inbound webhook URL + IP allowlisting** | The aggregator needs a public HTTPS URL to call (replacing the current `POST /api/v1/ussd/session` mock route) and Beelapay's infrastructure needs to allowlist the aggregator's outbound IP ranges (published by the aggregator) at the firewall/load-balancer level. |
| **Response format** | Real aggregators expect a **plain-text** body prefixed `CON ` (continue) or `END ` (terminate) — not JSON. `ussd.service.js#handleUssdRequest` already computes both the JSON shape (used by this mock/tests) and the underlying session-continuation decision internally; a real integration's route handler would render the `CON `/`END ` text instead of `res.json(...)`, with no change to the session engine itself. |
| **Character/length limits** | Most aggregators cap a single USSD screen at **182 characters** (some networks less). Every screen string in `ussdFlows.js` should be audited against the specific aggregator's documented limit before go-live — this sandbox has not enforced or tested a length cap, since no real aggregator exists to reject an oversized screen. |
| **Session ID semantics** | A real aggregator assigns and owns the `sessionId` (unique per dial-in) and expects it to be unique indefinitely — our `UssdSession.sessionId` unique index already assumes this; no change needed there. |
| **Encoding** | GSM 7-bit default alphabet (not full Unicode) is the safe assumption for USSD screen text on most legacy handsets still common in low-connectivity regions — no non-ASCII characters should appear in any screen string without first confirming the aggregator/handset support. |
| **Network latency/SLA** | A real USSD session has a strict end-to-end response-time budget (aggregators typically enforce ~10-30 seconds per screen before timing the session out on their side, independent of Beelapay's own `USSD_SESSION_IDLE_TTL_SECONDS`). Any production deployment needs its own latency budget/monitoring for the `/ussd/session` route specifically, tighter than ordinary API SLOs. |
| **Numbering plan / MSISDN format** | `phoneNumber` as delivered by a real aggregator typically arrives in full international MSISDN format (e.g. `+211XXXXXXXXX` for South Sudan) — `ussdFlows.js` and `User.phone` matching should be confirmed against the specific aggregator's exact format (some normalize a leading `0` differently than others). |

### 1.2 What stays the same

The session engine (`ussd.service.js`), all 10 journey handlers
(`ussdFlows.js`), the session/retry/timeout constants (`constants/ussd.js`),
and every downstream call into `wallet.service.js`/`payment.service.js`/
`pin.service.js`/`beneficiary.service.js` require **no change** to support a
real aggregator — the mock boundary is narrowly the HTTP
request/response shape at `POST /api/v1/ussd/session` itself.

---

## 2. SMS gateway integration

Beelapay's mock SMS transport (`services/notifications/smsAdapter.js`,
wrapped by `services/sms/smsNotificationService.js`) stands in for a real
SMS gateway/aggregator (e.g. a South-Sudan-specific MNO SMS gateway, or a
pan-African aggregator such as Africa's Talking, Twilio with local number
support where available, or a direct MNO bulk-SMS agreement).

### 2.1 What must be supplied before go-live

| Requirement | Detail |
|---|---|
| **Gateway account + API credentials** | API key/secret or basic-auth credentials for the chosen provider — would be read from a new env var (e.g. `SMS_GATEWAY_API_KEY`, `SMS_GATEWAY_API_SECRET`) and never committed, mirroring exactly how `PAYMENT_PROVIDER_WEBHOOK_SECRET` is handled in M07 — **no such variable exists yet**, since there is no real gateway to authenticate against. |
| **Sender ID registration** | Most markets (South Sudan included, via MNO policy) require a registered alphanumeric sender ID (e.g. `BEELAPAY`) or a dedicated short code/long number — a regulatory/commercial step, not an engineering one, and it must be approved *before* any production traffic is sent, or messages may be silently dropped or re-labeled by the carrier. |
| **Delivery-receipt webhook** | A real gateway reports final delivery status (delivered/failed/undeliverable) asynchronously via its own webhook — `smsMessage.model.js`'s `status`/`deliveredAt`/`failedAt` fields already exist for this; the mock's `delayed`/`outage` modes currently simulate this *locally* via `setTimeout` rather than via an inbound callback, since no real gateway exists to call one. A production integration would add a new signed-webhook route (mirroring M07's own `ingestProviderCallback` pattern: HMAC verification, replay protection via a delivery-report event id) rather than relying on the local-timer simulation. |
> **Important distinction**, called out explicitly here because this is the kind of thing an on-call engineer discovers at 2am otherwise: `sendTypedSms`'s current *synchronous* return (`queued`/`sent`/`delivered`) is a mock convenience — a real gateway only tells you a message was *accepted for sending*, never that it was delivered, within that same request/response. The delivery-receipt webhook above is not optional polish; it is the only source of truth for `delivered`/`failed` in production. |
| **Rate limits / cost** | SMS is billed per message by the gateway/MNO; a production rollout needs a cost/budget check (and, likely, a configurable rate limiter) that this mock sandbox has no reason to implement, since sending is free and instantaneous here. |
| **Message length / concatenation (SMS segments)** | Standard GSM-7 SMS is 160 characters per segment (70 for Unicode); a longer message is billed and delivered as multiple concatenated segments. Every message template in `smsNotificationService.js` should be audited for length against the target gateway's segmentation billing before go-live. |
| **Opt-out / regulatory compliance (where applicable)** | Depending on final regulatory guidance for South Sudan, transactional (non-marketing) SMS such as OTPs and transaction alerts is typically exempt from opt-out requirements, but this should be confirmed with the specific gateway/regulator before go-live rather than assumed. |
| **Numbering/MSISDN format** | Same consideration as §1.1's USSD numbering-plan note — confirm the exact format the chosen SMS gateway expects for South Sudanese numbers. |

### 2.2 What stays the same

`SMS_MESSAGE_TYPE`, the six notification templates, the `SmsMessage` durable
log, and every call site that triggers a notification (OTP issuance,
registration, transaction debit/credit, payment confirmation, PIN-lockout
security alert) require **no change** — the swap is narrowly inside
`services/notifications/smsAdapter.js#sendSms`, replacing the current
sandbox no-op with a real gateway SDK/HTTP call, plus the new
delivery-receipt webhook described above. `SmsConfig`'s `mode`/`delayMs`
fields would most likely be retired once a real gateway is wired up (there
is no "simulation mode" once delivery is real), but the `SmsConfig`
document itself could be repurposed to hold the live gateway's own
rate-limit/budget configuration instead.

---

## 3. Shared configuration note

Neither the USSD nor the SMS integration above introduces a new money-
movement path — both remain strictly notification/channel-access concerns
in front of the **unchanged** `payment.service.js`/`financial-core` ledger
primitives. No amount of real-gateway configuration changes who is allowed
to call `postJournal`/`placeHold`/`captureHold`/`releaseHold`/
`refundTransaction`/`reverseTransaction`, or how; the brief's own
non-negotiable rule from M07 ("External providers must never directly
modify wallet balances") applies identically to a future real USSD
aggregator and a future real SMS gateway as it already does to the mock
payment-provider adapters.
