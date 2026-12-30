import { MockProviderBase } from './MockProviderBase.js';

/** MTN MoMo mobile-money rail. Mock only — see BankSsipssProvider's header note. */
export class MomoProvider extends MockProviderBase {
  constructor() {
    super('mobile_money_momo');
  }
}

export default MomoProvider;
