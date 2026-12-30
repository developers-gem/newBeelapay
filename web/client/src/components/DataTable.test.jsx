import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DataTable } from './DataTable.jsx';

const columns = [
  { key: 'name', header: 'Name' },
  { key: 'amount', header: 'Amount', align: 'right' },
];

function makeRows(n) {
  return Array.from({ length: n }, (_, i) => ({ id: String(i), name: `Row ${i}`, amount: i }));
}

describe('DataTable', () => {
  it('shows a loading state', () => {
    render(<DataTable columns={columns} rows={[]} isLoading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });

  it('shows an error state with a retry affordance', () => {
    let retried = false;
    render(<DataTable columns={columns} rows={[]} error="Network error" onRetry={() => (retried = true)} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Network error');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retried).toBe(true);
  });

  it('shows an empty state when there are no rows', () => {
    render(<DataTable columns={columns} rows={[]} emptyTitle="No payments" />);
    expect(screen.getByText('No payments')).toBeInTheDocument();
  });

  it('renders rows and paginates client-side', () => {
    render(<DataTable columns={columns} rows={makeRows(25)} pageSize={10} />);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 10); // header + 10 body rows
    expect(screen.getByText('Showing', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Row 10')).toBeInTheDocument();
  });

  it('filters rows by the search box using searchableText', () => {
    render(
      <DataTable
        columns={columns}
        rows={makeRows(5)}
        searchPlaceholder="Search rows"
        searchableText={(row) => row.name}
      />,
    );
    fireEvent.change(screen.getByPlaceholderText('Search rows'), { target: { value: 'Row 3' } });
    expect(screen.getByText('Row 3')).toBeInTheDocument();
    expect(screen.queryByText('Row 1')).not.toBeInTheDocument();
  });
});
