/** The provider is unreachable/down — distinct from a clean business rejection (wrong account, insufficient provider-side limit, etc.). */
export class ProviderOutageError extends Error {
  constructor(providerName, message = `${providerName} is currently unavailable`) {
    super(message);
    this.name = 'ProviderOutageError';
    this.providerName = providerName;
    this.code = 'PROVIDER_OUTAGE';
  }
}

export default { ProviderOutageError };
