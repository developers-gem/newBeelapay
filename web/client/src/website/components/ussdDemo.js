/** A short, offline version of the *247# menu. Wording follows api/src/modules/ussd/ussdFlows.js. */
const MENU = 'BeelaPay\n1. Balance\n2. History\n3. Beneficiaries\n4. Transfer\n5. Pay merchant\n6. Change PIN\n7. Help\n8. Freeze card\n0. Exit';
const PIN_NOTE = 'PIN: ****\n(filled in for this demo)\n\nPress Send';

export const START = { step: 'idle', screen: '', input: '*247#', end: false, balance: 248500 };

const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2 });
const go = (state, step, screen, extra) => ({ ...state, step, screen, input: '', end: false, ...extra });
const finish = (state, screen, extra) => go(state, 'done', screen, { end: true, ...extra });

const startAgain = (state) => ({ ...START, balance: state.balance });

/** What the network answers when `state.input` is sent. */
export function send(state) {
  const { step, input } = state;

  if (step === 'done') return startAgain(state);
  if (step === 'idle') {
    if (input !== '*247#') return go(state, 'idle', 'Dial *247# to start', { input: '*247#' });
    return go(state, 'pin', `Welcome back to BeelaPay.\n\n${PIN_NOTE}`);
  }
  if (step === 'pin') return go(state, 'menu', MENU);

  if (step === 'menu') {
    if (input === '1') return finish(state, `Your balances:\nSSP: ${money(state.balance)}\nUSD: 320.00`);
    if (input === '4') return go(state, 'transfer', 'Transfer\n1. To my family wallet\n2. To another BeelaPay user\n0. Back');
    if (input === '7') return finish(state, 'Help\nNever share your PIN. BeelaPay will not ask for it by phone or message.');
    if (input === '0') return finish(state, 'Thank you for using BeelaPay.');
    if (/^[23568]$/.test(input)) return go(state, 'other', 'This demo covers Balance, Transfer and Help.\n0. Back');
    return go(state, 'menu', `Invalid option.\n${MENU.slice(9)}`);
  }
  if (step === 'other') return go(state, 'menu', MENU);

  if (step === 'transfer') {
    if (input === '1') return go(state, 'amount', 'Enter amount in SSP to send to your family wallet:');
    if (input === '2') return go(state, 'phone', "Enter the recipient's BeelaPay phone number:");
    if (input === '0') return go(state, 'menu', MENU);
    return go(state, 'transfer', 'Invalid option.\n1. To my family wallet\n2. To another BeelaPay user\n0. Back');
  }
  if (step === 'phone') {
    if (input.length < 9) return go(state, 'phone', 'Invalid phone number. Try again:');
    return go(state, 'amount', 'Enter amount in SSP to send:');
  }
  if (step === 'amount') {
    const amount = Number(input);
    if (!/^\d+$/.test(input) || amount === 0) return go(state, 'amount', 'Invalid amount. Enter amount in SSP:');
    if (amount > state.balance) return finish(state, 'Transfer failed: not enough money in your wallet.');
    return go(state, 'confirm', `Confirm: send ${money(amount)} SSP.\n\n${PIN_NOTE}`, { amount });
  }
  return finish(state, `Transaction successful.\nSent ${money(state.amount)} SSP.`, { balance: state.balance - state.amount });
}

export function press(state, key) {
  // After a finished session the next key starts dialling again.
  const input = state.step === 'done' ? '' : state.input;
  return input.length < 15 ? { ...state, step: state.step === 'done' ? 'idle' : state.step, screen: state.step === 'done' ? '' : state.screen, input: input + key } : state;
}

export function erase(state) {
  return { ...state, input: state.input.slice(0, -1) };
}
