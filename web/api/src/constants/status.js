/** Customer account status lifecycle (Technical Scope Module M01). */
export const ACCOUNT_STATUS = Object.freeze({
  PENDING: 'pending', // registered, phone not yet verified
  ACTIVE: 'active',
  RESTRICTED: 'restricted',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
});

/** KYC workflow states, exactly as specified in this module's brief. */
export const KYC_STATUS = Object.freeze({
  NOT_SUBMITTED: 'not_submitted',
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  ADDITIONAL_INFO_REQUIRED: 'additional_info_required',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
});

/** Valid forward transitions — guards against an invalid/skipped state. */
export const KYC_TRANSITIONS = Object.freeze({
  [KYC_STATUS.NOT_SUBMITTED]: [KYC_STATUS.DRAFT, KYC_STATUS.SUBMITTED],
  [KYC_STATUS.DRAFT]: [KYC_STATUS.SUBMITTED],
  [KYC_STATUS.SUBMITTED]: [KYC_STATUS.UNDER_REVIEW],
  [KYC_STATUS.UNDER_REVIEW]: [
    KYC_STATUS.ADDITIONAL_INFO_REQUIRED,
    KYC_STATUS.APPROVED,
    KYC_STATUS.REJECTED,
  ],
  [KYC_STATUS.ADDITIONAL_INFO_REQUIRED]: [KYC_STATUS.SUBMITTED],
  [KYC_STATUS.APPROVED]: [KYC_STATUS.SUSPENDED],
  [KYC_STATUS.REJECTED]: [KYC_STATUS.SUBMITTED],
  [KYC_STATUS.SUSPENDED]: [KYC_STATUS.UNDER_REVIEW],
});

export const OTP_PURPOSES = Object.freeze({
  REGISTRATION: 'registration',
  LOGIN: 'login',
  PASSWORD_RESET: 'password_reset',
  PIN_RESET: 'pin_reset',
});

export const CONSENT_TYPES = Object.freeze({
  KYC_DATA_PROCESSING: 'kyc_data_processing',
  CREDIT_DATA_SHARING: 'credit_data_sharing',
  MARKETING_COMMUNICATIONS: 'marketing_communications',
  OPEN_FINANCE_PARTNER_SHARING: 'open_finance_partner_sharing',
});
