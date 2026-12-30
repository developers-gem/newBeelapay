import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { TextField } from './TextField.jsx';

function Harness({ error }) {
  const { register } = useForm();
  return <TextField label="Legal name" name="legalName" register={register} error={error} />;
}

describe('TextField', () => {
  it('renders a label associated with its input', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Legal name');
    expect(input).toBeInTheDocument();
  });

  it('shows a validation error with an accessible role', () => {
    render(<Harness error={{ message: 'Required' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });
});
