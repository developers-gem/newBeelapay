import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { UpdateNotification } from './UpdateNotification.jsx';

describe('UpdateNotification (smoke)', () => {
  it('renders nothing when no update is pending', () => {
    const { container } = render(<UpdateNotification />);
    expect(container).toBeEmptyDOMElement();
  });
});
