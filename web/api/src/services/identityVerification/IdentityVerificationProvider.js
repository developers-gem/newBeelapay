/**
 * Adapter interface for identity-verification (KYC) providers — matches the
 * "KycProviderAdapter" named in
 * 03_System_Architecture_Database_API_Integration.md Part D. Any future
 * real vendor (a Smile Identity/Onfido-class provider — none is named or
 * committed to here) implements this exact shape; application code never
 * depends on a concrete provider, only on this interface.
 *
 * This is intentionally a plain JS "interface by convention" (duck typing)
 * rather than requiring a class hierarchy — swap the implementation
 * returned by getIdentityVerificationProvider() in index.js.
 */
export class IdentityVerificationProvider {
  /**
   * @param {object} input
   * @param {string} input.caseId - internal KycCase id, for correlation
   * @param {Array<{docType: string, storageKey: string}>} input.documents
   * @returns {Promise<{providerRef: string, outcome: 'approved'|'manual_review'|'rejected', reasons: string[]}>}
   */
  // eslint-disable-next-line no-unused-vars
  async verify({ caseId, documents }) {
    throw new Error('verify() must be implemented by a concrete provider');
  }
}

export default IdentityVerificationProvider;
