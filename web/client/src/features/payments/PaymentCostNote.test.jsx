import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PaymentCostNote, receiptCosts } from './PaymentCostNote.jsx';

const note = (payment) => render(<PaymentCostNote payment={{ currency: 'SSP', ...payment }} />).container;

describe('PaymentCostNote', () => {
  it('states the fee and the total on a first payment', () => {
    const container = note({ oneTimeFeeMinor: '212500', totalMinor: '312500' });
    expect(container).toHaveTextContent(/one-time fee of 2,125\.00/);
    expect(container).toHaveTextContent(/Total from your wallet: 3,125\.00/);
    expect(container).not.toHaveTextContent(/provider charges/);
  });

  it("states a provider's own charge and the total", () => {
    const container = note({ providerChargeMinor: '10000', oneTimeFeeMinor: '0', totalMinor: '110000' });
    expect(container).toHaveTextContent(/provider charges 100\.00 SSP/);
    expect(container).toHaveTextContent(/Total from your wallet: 1,100\.00/);
    expect(container).not.toHaveTextContent(/one-time fee/);
  });

  it('says nothing when nothing is added', () => {
    expect(note({ oneTimeFeeMinor: '0', providerChargeMinor: '0', totalMinor: '100000' })).toBeEmptyDOMElement();
  });

  it('adds up everything a receipt cost', () => {
    expect(receiptCosts({ feeMinor: '1', providerChargeMinor: '20', oneTimeFeeMinor: '300' })).toBe('321');
    expect(receiptCosts({ feeMinor: '1' })).toBe('1');
  });
});
