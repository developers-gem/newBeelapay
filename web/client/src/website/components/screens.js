/** Pictures of the phone app, made from the app itself by scripts/take-app-pictures.cjs. */
const files = import.meta.glob('../screens/*.webp', { eager: true, import: 'default' });
const screen = (name) => files[`../screens/${name}.webp`];

const NAMES = {
  onboarding: 'Welcome', register: 'Your details', 'register-code': 'The code from the SMS', 'pin-setup': 'Choose a PIN', 'account-ready': 'Ready', login: 'Sign in', 'app-lock': 'Open with your PIN',
  home: 'Home: all your money', services: 'All services', 'send-money': 'Send money', transactions: 'Payments', fx: 'Exchange', scan: 'Scan to pay', cards: 'Cards',
  'do-electricity': 'Electricity', 'do-school': 'School fees', 'do-flight': 'Flights', 'more-abroad': 'Send abroad',
  family: 'Family wallet', savings: 'Anaya', 'more-insights': 'Money health', 'more-diaspora': 'Money from abroad', 'more-group': 'Savings group', 'more-assistant': 'Ask BeelaPay',
  'more-loans': 'Loans', 'more-insurance': 'Insurance', 'more-grow': 'Grow money', 'more-farm': 'Farm', 'more-agents': 'Agents near me',
  business: 'Shop home', 'business-charge': 'Charge a customer', 'business-stock': 'Stock', 'more-invoices': 'Invoices', 'more-payouts': 'Pay-outs', agent: 'Agent home', 'agent-earnings': 'Agent earnings',
};
export const picture = (name) => ({ name, label: NAMES[name], src: screen(name) });
