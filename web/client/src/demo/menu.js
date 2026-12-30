import { DEMO } from './demoMode.js';

/** Extra menu links in demo mode: screens that show what comes after the first version. */
export const demoMenu = DEMO && {
  customer: [
    ['/services', 'All services'], ['/more/insights', 'Money health'], ['/more/scheduled', 'Scheduled payments'], ['/more/loans', 'Loans and credit score'], ['/more/insurance', 'Insurance'],
    ['/more/grow', 'Grow money'], ['/more/diaspora', 'Money from abroad'], ['/more/group', 'Savings group'], ['/more/farm', 'Farm'], ['/more/rewards', 'Rewards'], ['/more/agents', 'Agents near me'], ['/more/statements', 'Statements'], ['/more/disputes', 'Problems and refunds'],
  ],
  merchant: [
    ['/merchant/more/invoices', 'Invoices'], ['/merchant/more/links', 'Payment links'], ['/merchant/more/stock', 'Stock'], ['/merchant/more/customers', 'Customers'], ['/merchant/more/payouts', 'Pay-outs'], ['/merchant/more/staff', 'Shop staff'],
    ['/merchant/more/payroll', 'Pay staff'], ['/merchant/more/loan', 'Business loan'], ['/merchant/more/offers', 'Offers'],
  ],
  admin: [
    { label: 'Website and app', items: [['/admin/website', 'Website pages (CMS)'], ['/admin/more/app-content', 'App content'], ['/admin/more/messages', 'Messages'], ['/admin/more/languages', 'Languages']] },
    { label: 'Services', items: [['/admin/more/billers', 'Bills and top-ups'], ['/admin/more/agents', 'Agents'], ['/admin/more/lending', 'Loans'], ['/admin/more/insurance', 'Insurance'], ['/admin/more/families', 'Families and savings'], ['/admin/more/remittance', 'Money from abroad'], ['/admin/more/farm', 'Farm finance'], ['/admin/more/programmes', 'Government and aid'], ['/admin/more/campaigns', 'Offers and rewards']] },
    { label: 'Platform', items: [['/admin/more/disputes', 'Problems and refunds'], ['/admin/more/intelligence', 'Fraud and trust'], ['/admin/more/routing', 'Payment routing'], ['/admin/more/countries', 'Countries'], ['/admin/more/treasury', 'Treasury'], ['/admin/more/revenue', 'Revenue'], ['/admin/more/partners', 'Partners'], ['/admin/more/developers', 'Developer API'], ['/admin/more/reports', 'Reports']] },
  ],
};
