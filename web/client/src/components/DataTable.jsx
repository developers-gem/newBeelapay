import React, { useMemo, useState } from 'react';
import { Pagination } from './Pagination.jsx';
import { EmptyState, ErrorState } from './States.jsx';
import { SkeletonTable } from './Skeleton.jsx';

/**
 * A generic, accessible data table (Phase I brief: "Accessible tables.
 * Search and filters. Pagination. Loading states. Empty states. Error
 * states."). Client-side search + pagination over whatever `rows` the
 * caller already fetched — the backend's existing list endpoints return
 * complete arrays (no server-side pagination contract exists yet across
 * the API), so this matches current reality rather than assuming one.
 *
 * `columns`: [{ key, header, render?(row), align?: 'left'|'right', className? }]
 * `getRowKey(row)` defaults to `row.id`.
 * `searchableText(row)` returns the text a free-text search box matches
 * against; omit `onSearch`/pass no `searchPlaceholder` to hide the search
 * box entirely (e.g. for a table that is already filtered server-side).
 */
export function DataTable({
  columns,
  rows,
  getRowKey = (row) => row.id,
  isLoading = false,
  error = null,
  onRetry,
  emptyTitle = 'No results',
  emptyDescription,
  searchPlaceholder,
  searchableText,
  filters, // optional rendered filter controls, shown next to the search box
  pageSize = 10,
  caption,
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (!query || !searchableText) return rows || [];
    const needle = query.trim().toLowerCase();
    if (!needle) return rows || [];
    return (rows || []).filter((row) => searchableText(row).toLowerCase().includes(needle));
  }, [rows, query, searchableText]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  );

  if (isLoading) {
    // Skeleton rows give a data-dense table a loading treatment that keeps
    // its layout, rather than collapsing to a single centered spinner; the
    // visually-hidden text keeps this an accessible, announced "Loading…"
    // status for screen readers (and for this component's own test).
    return (
      <div role="status" aria-live="polite">
        <span className="sr-only">Loading…</span>
        <SkeletonTable rows={Math.min(pageSize, 6)} columns={columns.length} />
      </div>
    );
  }
  if (error) return <ErrorState error={error} onRetry={onRetry} />;

  return (
    <div>
      {(searchPlaceholder || filters) && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {searchPlaceholder && (
            <input
              type="search"
              className="input-field max-w-xs"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              aria-label={searchPlaceholder}
            />
          )}
          {filters}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              {caption && <caption className="sr-only">{caption}</caption>}
              <thead className="text-left text-ink-500">
                <tr>
                  {columns.map((col) => (
                    <th key={col.key} scope="col" className={`pb-2 pr-4 font-medium last:pr-0 ${col.align === 'right' ? 'text-right' : ''}`}>
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={getRowKey(row)} className="border-t border-ink-100 align-top transition hover:bg-surface-50">
                    {columns.map((col) => (
                      <td key={col.key} className={`py-2 pr-4 last:pr-0 ${col.align === 'right' ? 'text-right' : ''} ${col.className || ''}`}>
                        {col.render ? col.render(row) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} totalItems={filtered.length} pageSize={pageSize} />
        </>
      )}
    </div>
  );
}

export default DataTable;
