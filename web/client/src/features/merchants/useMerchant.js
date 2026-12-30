import { useQuery } from '@tanstack/react-query';
import { fetchMerchants } from './merchants.api.js';

/**
 * A customer owns zero or more Merchant records; every merchant screen in
 * this phase drives the first one (the common case for the South Sudan
 * MVP — mirrors the pre-split MerchantPortalPage's own assumption).
 * Centralized here so the 7 split-out merchant screens share one query
 * key and one "no merchant yet" rule instead of repeating it seven times.
 */
export function useMerchant() {
  const query = useQuery({ queryKey: ['merchants'], queryFn: fetchMerchants });
  const merchant = query.data?.[0] || null;
  return { ...query, merchant, merchantId: merchant?.id };
}

export default useMerchant;
