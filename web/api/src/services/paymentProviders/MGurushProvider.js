import { MockProviderBase } from './MockProviderBase.js';

/** mGurush mobile-money rail (South Sudan). Mock only — see BankSsipssProvider's header note. */
export class MGurushProvider extends MockProviderBase {
  constructor() {
    super('mobile_money_mgurush');
  }
}

export default MGurushProvider;
