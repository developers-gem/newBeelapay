# Pricing and the BeelaPay Cards

Source: the client's pitch deck (slides 9, 11 and 12) and their answers to our questions.

## Customer pricing

€1.50 with a customer's first successful payment, then no BeelaPay fee.

| Rule | How it works |
|---|---|
| What counts | Sending to someone else, paying a shop, or a bank/mobile-money payout. Deposits, exchange and moves to the customer's own family wallet do not. |
| How it is taken | Added on top of the amount, from the same wallet. The recipient or shop gets the full amount. Shown before the PIN on web, mobile and *247#. |
| Once only | `User.oneTimeFeePaymentId` is claimed atomically before posting, so simultaneous payments cannot both charge it. |
| Failure | Nothing is charged and the fee stays due. |
| Reversal | The fee is returned and is due again. |
| Refund | The fee is kept, because the payment did succeed. |
| Currency | A fixed amount per wallet currency: `ONE_TIME_FEE_MINOR_SSP`, `ONE_TIME_FEE_MINOR_USD`. The defaults (SSP 2,125.00 and USD 1.64) use sandbox rates. |
| Ledger | Credited to `REVENUE:FEES:one_time:<currency>`. |

BeelaPay's own payout and exchange fees are zero. Customers who paid before
this pricing have no claim recorded, so their next payment carries the fee.

## What banks and mobile-money companies charge

The customer pays it. Staff set the amount per provider and currency in
**System configuration**. Until they do, a made-up sample applies (see
[Placeholders](#placeholders-to-replace)), marked "Sample" there.

- It is added on top. The recipient gets the full amount.
- It is shown before the PIN, and on the receipt.
- It is fixed on the payment when it is created, so a later change does not alter it.
- It is credited to `CLEARING:PROVIDER_CHARGE:<rail>:<currency>`, never to revenue.
- A reversal returns it. A refund does not, because the provider did the work.

## Confirmed by the client

| Question | Answer |
|---|---|
| Business fee | 1.5% (`MERCHANT_DISCOUNT_RATE_BPS`) |
| Exchange margin | 1% (`FX_DEFAULT_SPREAD_BPS`) |
| Bank and mobile-money charges | The customer pays |
| €1.50 in SSP and USD | Keep the current amounts for now. Review them before launch: they use sandbox rates. |
| First payment and refund rules | As in the table above |
| Card colours | BeelaPay colours only |
| Cards | Four: Anaya, Personal, Entrepreneurs, Family |
| Card price | €5 for each card, for now |
| Who owns Anaya savings | The adult who opens them. The money only goes back to that adult's own wallet. |
| Anaya Card spending | Off until the adult sets an allowance |
| Family Cards | The family's main account holder can see, freeze and close every one |
| First payment made by card | The €1.50 is added to that purchase |
| Interest on Anaya savings | Yes. The client gave no rate. |
| Automatic monthly saving | Yes |
| Anaya on the website | Its own page, `/anaya`, beside Personal, Family and Business |

## Placeholders to replace

The client asked us to fill these in for now. Staff change them in **System
configuration**, with no code change. The starting values are in
`api/src/config/platformDefaults.js`.

| What | Placeholder | Needed from |
|---|---|---|
| Card price | SSP 7,083.33 and USD 5.47, about €5 at sandbox rates | Client |
| Savings interest | 3% a year in both currencies | Client, and the regulator |
| Bank payout charge | SSP 1,500.00 / USD 1.15 | Each bank |
| MoMo payout charge | SSP 600.00 / USD 0.45 | MoMo |
| m-GURUSH payout charge | SSP 500.00 / USD 0.40 | m-GURUSH |
| Banks | Eight that operate in South Sudan, with made-up codes | Client |

**BeelaPay has no agreement with any bank on the list. Never publish it as a list of partners.**
Set `SAMPLE_PROVIDER_CHARGES=false` before real customers pay, so nobody is charged a made-up amount.

## The four cards

| Card | Spends from | Who can order |
|---|---|---|
| Anaya | A child's savings | The adult who opened the savings |
| Personal | The customer's own wallet | Any verified customer |
| Entrepreneurs | The business's settlement balance, never the owner's wallet | The owner of an approved business |
| Family | The shared family wallet | The master, and members allowed to spend. Their own limits apply too. |

### Paying for a card

- The price is shown before the PIN and taken once, when the card is ordered. A replacement costs the same.
- An order is refused if the price changed after the customer saw it.
- A business pays from its settlement balance. Everyone else pays from their own wallet in the card's
  currency, never from a child's savings or the family wallet.
- No money, no card. If the server stops between making the card and taking the price, activating it takes the price.
- Ordering a card is not a first payment. It is credited to `REVENUE:FEES:card:<currency>`.

### Using a card

The rules below are ours, not the client's. They are easy to change now.

- One open card per person, source and currency. Ordering needs an approved identity check and the PIN.
- Activating and changing limits need the PIN. Freezing and closing do not, so a lost card can be stopped fast.
- Freeze: app, web, or option 8 on *247#. The holder cannot lift a freeze set by staff or the family's master.
- The family's master sees, freezes and closes the family's cards.
- A purchase that would need a compliance review is declined, because a card needs an answer at once.
- If a card makes the customer's first payment, the one-time fee is added to it. This is shown before ordering.

### Anaya savings

- We ask for a first name and a goal, with an optional target and date. No other data about the child.
- The adult owns the savings. Money can only go back to that adult's own wallet.
- Card spending starts at zero. The adult sets an allowance to turn it on.
- Up to ten goals.
- Saving is not a first payment, so it never carries the €1.50.

**Interest**

- Worked out on the balance at the end of each day (UTC), rounded down once a month.
- Paid early on the 1st for the month before, and then earns interest itself.
- A new rate starts on the 1st of the next month, so the current month never changes.
- Debited to `EXPENSE:SAVINGS_INTEREST:<currency>`: it is a cost to BeelaPay.
- The website says savings will earn interest but gives no rate until one is approved.

**Automatic saving**

- An amount, a day from 1 to 31 and one of the adult's own wallets. Setting it up needs the PIN, stopping it does not.
- The first transfer is never on the day it is set up. A short month uses its last day.
- It passes the same limits and checks as a transfer made by hand.
- Not enough money: that month is skipped and the customer is told. No debt, no second try.

**How they run.** Every server checks every five minutes (`JOBS_INTERVAL_SECONDS`) and a lock lets one do
the work. Each month has its own ledger key, so it can't be posted twice. After an outage, missed interest
is paid for every month, and automatic saving runs once.

## What is real and what is not

Cards work in the sandbox with a mock issuer. **They cannot be used in a shop.**
The website presents them as planned. "Join the card list" goes to the contact form.

Before launch, in order: an issuing bank or licensed card programme, a card
network, regulatory approval, and a card processor. Then:

1. Replace `api/src/services/cardIssuer/MockCardIssuer.js` with the processor's API.
2. Match `POST /webhooks/cards` to their messages. A purchase is taken in one step
   today; most networks reserve first and collect later.
3. Add delivery addresses, the card's own PIN, disputes and cash withdrawals.
4. Confirm the card price, and get approval for Anaya. Taking savings and paying interest on them usually
   needs a deposit licence or a licensed bank as partner.

We store the last four digits and the issuer's token. Full card numbers never reach BeelaPay.

The design is in `card/card-design-sheet.pdf` (real size on A3) and `packages/shared/src/BankCard.jsx`,
used by both the website and the web app. The mobile app draws the same card in `bank_card_view.dart`.
