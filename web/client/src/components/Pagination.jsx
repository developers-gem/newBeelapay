import React from 'react';

/**
 * A small, accessible pager (Phase I brief: "Pagination"). Used both
 * standalone (for a page that already has its own <table> markup) and
 * internally by DataTable.
 */
export function Pagination({ page, pageCount, onPageChange, totalItems, pageSize }) {
  if (pageCount <= 1) return null;

  const from = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pagination">
      <p className="text-ink-500">
        {totalItems > 0 ? (
          <>
            Showing <span className="font-medium text-ink-700">{from}</span>–<span className="font-medium text-ink-700">{to}</span> of{' '}
            <span className="font-medium text-ink-700">{totalItems}</span>
          </>
        ) : (
          'No results'
        )}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          Previous
        </button>
        <span className="text-ink-500">
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
        >
          Next
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
