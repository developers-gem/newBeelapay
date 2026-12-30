import { SandboxFxRateProvider } from './SandboxFxRateProvider.js';

let provider;

/** Single place that decides which concrete FX rate provider is wired up — see services/identityVerification/index.js for the identical pattern used by M02. */
export function getFxRateProvider() {
  if (!provider) {
    provider = new SandboxFxRateProvider();
  }
  return provider;
}

export default getFxRateProvider;
