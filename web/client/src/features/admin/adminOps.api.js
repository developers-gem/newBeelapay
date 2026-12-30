import { apiClient } from '../../api/client.js';
import { DEMO } from '../../demo/demoMode.js';
import sampleDocument from '../../demo/sample-document.svg?inline';

// --- Dashboard (Module M10) -------------------------------------------------

export async function adminFetchDashboard() {
  const { data } = await apiClient.get('/admin/dashboard');
  return data;
}

// --- Customer management (Module M10) --------------------------------------

/** { customers, total, page, limit }. `type` is 'customer' or 'staff'. */
export async function adminSearchUsers(params) {
  const { data } = await apiClient.get('/admin/customers', { params });
  return data;
}

// --- Staff accounts (super admin) ------------------------------------------

export async function adminFetchStaff() {
  const { data } = await apiClient.get('/admin/staff');
  return data.staff;
}

/** Returns { staff, password }. The password can't be read again. */
export async function adminCreateStaff({ legalName, phone, email, roles }) {
  const { data } = await apiClient.post('/admin/staff', { legalName: legalName.trim(), phone: phone.trim(), email: email.trim() || undefined, roles });
  return data;
}

export async function adminSetStaffRoles(userId, roles) {
  const { data } = await apiClient.put(`/admin/staff/${userId}/roles`, { roles });
  return data;
}

export async function adminResetStaffPassword(userId) {
  const { data } = await apiClient.post(`/admin/staff/${userId}/password`);
  return data;
}

export async function adminFetchCustomer(userId) {
  const { data } = await apiClient.get(`/admin/customers/${userId}`);
  return data;
}

export async function adminFetchCustomerDocuments(userId) {
  const { data } = await apiClient.get(`/admin/customers/${userId}/documents`);
  return data.documents;
}

export async function adminFetchCustomerAuditHistory(userId, params) {
  const { data } = await apiClient.get(`/admin/customers/${userId}/audit-history`, { params });
  return data.events;
}

/** A signed, short-lived access token for one restricted document — the same mechanism the document owner's own download uses (kyc.service.js#createDocumentAccessToken), never a separate admin-only bypass. */
export async function fetchDocumentAccessToken(documentId) {
  const { data } = await apiClient.get(`/kyc/documents/${documentId}/access-token`);
  return data;
}

export function documentRawUrl({ storageKey, token }) {
  if (DEMO) return sampleDocument;
  const base = apiClient.defaults.baseURL;
  return `${base}/documents/raw?key=${encodeURIComponent(storageKey)}&token=${encodeURIComponent(token)}`;
}

/** Account-level freeze/unfreeze ("Freeze/unfreeze accounts with authorization" — brief): restricted/suspended/active/closed, gated to support/admin/super_admin. Pre-existing, single-step (not maker-checker) — distinct from a per-wallet freeze below, which moves money access and so is maker-checker-gated. */
export async function adminChangeAccountStatus(userId, status, reason) {
  const { data } = await apiClient.post(`/admin/users/${userId}/status`, { status, reason });
  return data;
}

// --- KYC management (Module M02 compliance review, surfaced as its own admin screen) ---

export async function adminFetchKycCases(status) {
  const { data } = await apiClient.get('/admin/kyc/cases', { params: status ? { status } : undefined });
  return data.cases;
}

export async function adminDecideKycCase(userId, status, note) {
  const { data } = await apiClient.post(`/admin/kyc/cases/${userId}/decision`, { status, note: note || undefined });
  return data;
}

// --- System-wide audit log (Module M10 "Audit logs" admin screen) ---

/** { events, page, hasMore } */
export async function adminFetchActivity(params) {
  const { data } = await apiClient.get('/admin/audit-events', { params });
  return data;
}

// --- Maker-checker approvals queue (Module M10) -----------------------------

export async function adminFetchApprovals({ status, type } = {}) {
  const { data } = await apiClient.get('/admin/approvals', { params: { status, type } });
  return data.requests;
}

export async function adminFetchApproval(id) {
  const { data } = await apiClient.get(`/admin/approvals/${id}`);
  return data;
}

export async function adminDecideApproval(id, decision, reason) {
  const { data } = await apiClient.post(`/admin/approvals/${id}/decision`, { decision, reason: reason || undefined });
  return data;
}

export async function adminCancelApproval(id) {
  const { data } = await apiClient.post(`/admin/approvals/${id}/cancel`);
  return data;
}

// --- Maker-checker-gated wallet/ledger operations (Module M10) -------------
// Each of these now files a pending ApprovalRequest (202 Accepted) rather
// than executing immediately — see the approvals queue above.

export async function adminRequestWalletFreeze(walletId, reason) {
  const { data } = await apiClient.post(`/admin/wallets/${walletId}/freeze`, { reason });
  return data;
}

export async function adminRequestWalletUnfreeze(walletId, reason) {
  const { data } = await apiClient.post(`/admin/wallets/${walletId}/unfreeze`, { reason });
  return data;
}

export async function adminRequestLedgerTransactionReversal(transactionId, reason) {
  const { data } = await apiClient.post(`/admin/ledger/transactions/${transactionId}/reverse`, { reason });
  return data;
}

// --- Reconciliation (Module M11) --------------------------------------------

export async function adminImportStatement({ source, providerName, fileName, csvContent }) {
  const { data } = await apiClient.post('/admin/reconciliation/batches', { source, providerName, fileName, csvContent });
  return data;
}

export async function adminFetchReconciliationBatches({ source, providerName } = {}) {
  const { data } = await apiClient.get('/admin/reconciliation/batches', { params: { source, providerName } });
  return data.batches;
}

export async function adminFetchReconciliationBatch(batchId) {
  const { data } = await apiClient.get(`/admin/reconciliation/batches/${batchId}`);
  return data;
}

export async function adminFetchReconciliationRecords({ batchId, status, providerName } = {}) {
  const { data } = await apiClient.get('/admin/reconciliation/records', { params: { batchId, status, providerName } });
  return data.records;
}

export async function adminAddReconciliationNote(recordId, note) {
  const { data } = await apiClient.post(`/admin/reconciliation/records/${recordId}/notes`, { note });
  return data;
}

export async function adminResolveReconciliationRecord(recordId, { resolutionType, note, paymentId }) {
  const { data } = await apiClient.post(`/admin/reconciliation/records/${recordId}/resolve`, { resolutionType, note, paymentId: paymentId || undefined });
  return data;
}

export async function adminFetchReconciliationReport({ providerName, from, to } = {}) {
  const { data } = await apiClient.get('/admin/reconciliation/reports', { params: { providerName, from, to } });
  return data.report;
}

export async function adminFetchInternalLedgerReconciliation() {
  const { data } = await apiClient.get('/admin/reconciliation/internal-ledger');
  return data;
}

// --- Website enquiries --------------------------------------------------------

export async function adminFetchEnquiries({ status } = {}) {
  const { data } = await apiClient.get('/admin/enquiries', { params: { status } });
  return data.enquiries;
}

export async function adminSetEnquiryStatus(id, status) {
  const { data } = await apiClient.patch(`/admin/enquiries/${id}`, { status });
  return data;
}
