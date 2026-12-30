import crypto from 'node:crypto';
import { IdentityVerificationProvider } from './IdentityVerificationProvider.js';

/**
 * Sandbox/mock implementation of IdentityVerificationProvider. Per the
 * brief: "Do not invent live KYC provider integrations. Implement a
 * sandbox verification provider." This is deterministic-ish but not
 * trivially gameable in an obvious way for demos/tests: it is driven by a
 * simple, documented rule rather than a real document-verification model,
 * and every outcome is clearly labeled as coming from the sandbox so it is
 * never mistaken for a real vendor's decision.
 *
 * Rule: requires at least one non-selfie identity document AND one selfie.
 * If both are present, outcome is "manual_review" (the safe default — a
 * human compliance officer always makes the real decision in this
 * foundations phase; see kyc.service.js, which never auto-approves).
 * Missing either is "rejected" with a reason explaining what's missing.
 */
export class SandboxIdentityVerificationProvider extends IdentityVerificationProvider {
  async verify({ caseId: _caseId, documents }) {
    // Simulate network latency of a real provider call.
    await new Promise((resolve) => setTimeout(resolve, 50));

    const hasIdentityDoc = documents.some((d) =>
      ['national_id', 'passport', 'drivers_license'].includes(d.docType),
    );
    const hasSelfie = documents.some((d) => d.docType === 'selfie');

    const providerRef = `sandbox-${crypto.randomUUID()}`;

    if (hasIdentityDoc && hasSelfie) {
      return {
        providerRef,
        outcome: 'manual_review',
        reasons: ['Sandbox provider: documents present; routed to human compliance review.'],
      };
    }

    const reasons = [];
    if (!hasIdentityDoc) reasons.push('No government-issued identity document provided.');
    if (!hasSelfie) reasons.push('No selfie/liveness capture provided.');

    return { providerRef, outcome: 'rejected', reasons };
  }
}

export default SandboxIdentityVerificationProvider;
