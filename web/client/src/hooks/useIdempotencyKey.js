import { useRef, useCallback } from 'react';
import { newIdempotencyKey } from '../features/payments/payments.api.js';

/**
 * A stable idempotency key for one logical money-moving submission (brief:
 * "Protection against accidental duplicate payment submissions"). The same
 * key is returned across re-renders and across a retried submit of the
 * same attempt (a network blip, a timeout, clicking "Submit" again before
 * the button has visibly disabled) — the backend's existing
 * Idempotency-Key contract then guarantees the second request is a no-op
 * if the first one actually went through. Call `reset()` only once the
 * attempt is genuinely over (a successful submission, or the person
 * changes the form enough that it is a new, different payment).
 */
export function useIdempotencyKey() {
  const keyRef = useRef(newIdempotencyKey());

  const reset = useCallback(() => {
    keyRef.current = newIdempotencyKey();
  }, []);

  const getKey = useCallback(() => keyRef.current, []);

  return { getKey, reset };
}

export default useIdempotencyKey;
