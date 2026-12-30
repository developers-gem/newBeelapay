import { SandboxIdentityVerificationProvider } from './SandboxIdentityVerificationProvider.js';

let provider;

/**
 * Single place that decides which concrete provider is wired up. Swapping
 * to a real vendor later is a one-line change here — nothing else in the
 * codebase references a concrete provider class.
 */
export function getIdentityVerificationProvider() {
  if (!provider) {
    provider = new SandboxIdentityVerificationProvider();
  }
  return provider;
}

export default getIdentityVerificationProvider;
