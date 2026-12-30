/** Everyday words for the codes the API uses. A code without its own words loses its underscores. */
const WORDS = {
  p2p_transfer: 'Person to person', own_transfer: 'Between own wallets', merchant_payment: 'Paid in a shop', external_payout: 'Sent to a bank or mobile money', fx_conversion: 'Exchange',
  bill_payment: 'Bill', school_fees: 'School fees', service_payment: 'Service', savings_deposit: 'Into Anaya', savings_withdrawal: 'Out of Anaya', card_purchase: 'Card payment', salary: 'Salary', deposit: 'Money added',
  internal: 'Inside BeelaPay', bank_ssipss: 'Bank transfer', mobile_money_momo: 'Mobile money (MoMo)', mobile_money_mgurush: 'Mobile money (m-Gurush)',
  national_id: 'National ID', sole_proprietor: 'Owned by one person', limited_company: 'Limited company', ngo: 'NGO',
  under_review: 'Being checked', additional_info_required: 'More papers needed', pending_approval: 'Waiting for approval', not_submitted: 'Not sent yet', settled: 'Done', processing: 'On its way',
  provider_statement: 'Provider statement', bank_statement: 'Bank statement', write_off: 'Write off', User: 'Person', ApprovalRequest: 'Request', Merchant: 'Shop',
};
export function plain(code) {
  if (!code) return '';
  if (WORDS[code]) return WORDS[code];
  const words = String(code).replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
