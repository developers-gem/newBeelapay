import { AsyncLocalStorage } from 'node:async_hooks';

/** What the current request looks like ({ ip, user }), for code that has no `req`, such as utils/audit.js. */
export const requestStore = new AsyncLocalStorage();
