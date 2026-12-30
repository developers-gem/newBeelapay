import { minorToDisplay } from '@beelapay/shared/format';
import { roleLabel } from './staffRoles.js';

const LABELS = {
  'auth.register.initiated': 'Started signing up',
  'auth.register.completed': 'Finished signing up',
  'auth.login.success': 'Signed in',
  'auth.login.otp_success': 'Signed in with a code',
  'auth.login.failed': 'Wrong password',
  'auth.login.locked': 'Sign-in locked after too many wrong passwords',
  'auth.logout': 'Signed out',
  'auth.password_changed': 'Changed their password',
  'auth.password_reset.completed': 'Reset their password by phone',
  'auth.pin.verify_failed': 'Wrong PIN',
  'auth.refresh.reuse_detected': 'Session closed: it was used from two places',
  'device.revoked': 'Signed a device out',
  'profile.updated': 'Changed profile details',
  'staff.created': 'Added a staff member',
  'staff.roles_changed': 'Changed staff roles',
  'staff.password_reset': 'Gave a staff member a new password',
  'admin.account_status.changed': 'Changed an account’s status',
  'admin.wallet.frozen': 'Froze a wallet',
  'admin.wallet.unfrozen': 'Unfroze a wallet',
  'admin.ledger.transaction_reversed': 'Reversed a transaction',
  'admin.approval.requested': 'Asked for an approval',
  'admin.approval.approved': 'Approved a request',
  'admin.approval.rejected': 'Rejected a request',
  'admin.approval.cancelled': 'Cancelled a request',
  'kyc.submitted': 'Sent identity documents for checking',
  'kyc.decision': 'Decided an identity check',
  'kyc.document.uploaded': 'Uploaded an identity document',
  'kyc.document.access_token_issued': 'Opened an identity document',
  'platform_settings.changed': 'Changed prices, interest or banks',
  'payment_provider.config_changed': 'Changed a payment provider’s settings',
  'sms.config_updated': 'Changed SMS settings',
  'payment.deposit.settled': 'Added money',
  'payment.deposit.failed': 'Adding money failed',
  'wallet.transfer': 'Moved money between wallets',
  'card.test_purchase': 'Made a test card purchase',
};

/** "merchant.kyb_decision" → "Merchant kyb decision", for anything without its own wording. */
export function describeAction(action) {
  if (LABELS[action]) return LABELS[action];
  const words = action.replace(/[._]/g, ' ');
  return words[0].toUpperCase() + words.slice(1);
}

const list = (roles) => roles.map(roleLabel).join(', ') || 'none';

/** The short extra line under an action: what changed, how much, and why. */
export function describeDetails({ before, after }) {
  const parts = [];
  if (after?.roles) parts.push(before?.roles ? `${list(before.roles)} → ${list(after.roles)}` : list(after.roles));
  if (after?.amountMinor && after.currency) parts.push(`${after.currency} ${minorToDisplay(after.amountMinor, after.currency)}`);
  if (after?.status) parts.push([before?.status, after.status].filter(Boolean).join(' → ').replace(/_/g, ' '));
  if (after?.docType) parts.push(after.docType.replace(/_/g, ' '));
  if (after?.last4) parts.push(`card ending ${after.last4}`);
  if (after?.reason) parts.push(`“${after.reason}”`);
  if (after?.note) parts.push(`“${after.note}”`);
  return parts.join(' · ');
}

/** Nobody is signed in yet during a failed sign-in, and some work runs by itself. */
export function describeActor(event) {
  if (event.actor) return event.actor.name;
  if (event.actorId) return 'Unknown account';
  return event.action.startsWith('auth.') ? 'Not signed in' : 'System';
}
