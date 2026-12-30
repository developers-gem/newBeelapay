import { describe, it, expect } from 'vitest';
import { describeNetworkError, NETWORK_FAILURE_KIND } from './networkError.js';

describe('describeNetworkError', () => {
  it('classifies a connection error with no response as offline', () => {
    const result = describeNetworkError({ message: 'Network Error' });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.OFFLINE);
    expect(result.isRetryable).toBe(true);
  });

  it('classifies a timeout', () => {
    const result = describeNetworkError({ code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.TIMEOUT);
    expect(result.isRetryable).toBe(true);
  });

  it('classifies a 401 as session expired', () => {
    const result = describeNetworkError({ response: { status: 401, data: {} } });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.SESSION_EXPIRED);
    expect(result.isRetryable).toBe(false);
  });

  it('classifies a 403 as forbidden and surfaces the server message', () => {
    const result = describeNetworkError({ response: { status: 403, data: { error: { message: 'Not allowed' } } } });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.FORBIDDEN);
    expect(result.message).toBe('Not allowed');
  });

  it('classifies a 404 as not found', () => {
    const result = describeNetworkError({ response: { status: 404, data: {} } });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.NOT_FOUND);
  });

  it('classifies a 409 as conflict', () => {
    const result = describeNetworkError({ response: { status: 409, data: {} } });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.CONFLICT);
  });

  it('classifies a 422 as validation', () => {
    const result = describeNetworkError({ response: { status: 422, data: { message: 'Invalid amount' } } });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.VALIDATION);
    expect(result.message).toBe('Invalid amount');
  });

  it('classifies a 500 as server unavailable and retryable', () => {
    const result = describeNetworkError({ response: { status: 500, data: {} } });
    expect(result.kind).toBe(NETWORK_FAILURE_KIND.SERVER_UNAVAILABLE);
    expect(result.isRetryable).toBe(true);
  });

  it('is idempotent when called on an already-classified failure', () => {
    const once = describeNetworkError({ response: { status: 500, data: {} } });
    const twice = describeNetworkError(once);
    expect(twice).toBe(once);
  });
});
