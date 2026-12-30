export const KYB_STATUS_COPY = {
  not_submitted: { label: 'Not submitted', tone: 'text-ink-500' },
  submitted: { label: 'Submitted', tone: 'text-amber-600' },
  under_review: { label: 'Under review', tone: 'text-amber-600' },
  additional_info_required: { label: 'Additional information required', tone: 'text-amber-600' },
  approved: { label: 'Approved', tone: 'text-mint-ink' },
  rejected: { label: 'Rejected', tone: 'text-danger' },
};

export const ACCOUNT_STATUS_COPY = {
  pending_approval: { label: 'Pending approval', tone: 'text-amber-600' },
  active: { label: 'Active', tone: 'text-mint-ink' },
  suspended: { label: 'Suspended', tone: 'text-danger' },
  rejected: { label: 'Rejected', tone: 'text-danger' },
  closed: { label: 'Closed', tone: 'text-ink-500' },
};

export default { KYB_STATUS_COPY, ACCOUNT_STATUS_COPY };
