// The server decides what each role may do (api/src/constants/roles.js). This only shapes the screens.
export const STAFF_ROLES = [
  { id: 'super_admin', label: 'Super admin', description: 'Everything, including staff accounts and their roles' },
  { id: 'admin', label: 'Admin', description: 'Everything except staff accounts' },
  { id: 'compliance', label: 'Compliance', description: 'Identity checks, shops and the activity log' },
  { id: 'finance_operator', label: 'Finance', description: 'Payments, ledger, reconciliation and prices' },
  { id: 'finance_approver', label: 'Finance approver', description: 'Approves what others request' },
  { id: 'support', label: 'Support', description: 'Helps customers, changes account status, answers enquiries' },
  { id: 'merchant_operator', label: 'Shops', description: 'Reviews and manages shops' },
];

const STAFF_IDS = STAFF_ROLES.map((r) => r.id);
const LABELS = { customer: 'Customer', merchant: 'Shop', master: 'Family lead', attached: 'Family member', agent: 'Agent' };

export const roleLabel = (id) => STAFF_ROLES.find((r) => r.id === id)?.label || LABELS[id] || id;
export const hasRole = (user, roles) => (user?.roles || []).some((r) => roles.includes(r));
export const isStaff = (user) => hasRole(user, STAFF_IDS);
export const isSuperAdmin = (user) => hasRole(user, ['super_admin']);
/** Staff who also have a customer or shop account of their own keep those menus. */
export const isStaffOnly = (user) => isStaff(user) && user.roles.every((r) => STAFF_IDS.includes(r));

const DASHBOARD_ROLES = STAFF_IDS.filter((r) => r !== 'merchant_operator');

/** Where someone lands after signing in. */
export function homeFor(user) {
  if (!isStaff(user)) return '/';
  return hasRole(user, DASHBOARD_ROLES) ? '/admin/dashboard' : '/admin/merchants';
}
