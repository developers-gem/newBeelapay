import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  adminImportStatement,
  adminFetchReconciliationBatches,
  adminFetchReconciliationRecords,
  adminAddReconciliationNote,
  adminResolveReconciliationRecord,
  adminFetchReconciliationReport,
  adminFetchInternalLedgerReconciliation,
} from './adminOps.api.js';

const VIEWER_ROLES = ['finance_operator', 'finance_approver', 'compliance', 'admin', 'super_admin'];
const OPERATOR_ROLES = ['finance_operator', 'admin', 'super_admin'];
const RECORD_STATUSES = ['unmatched', 'matched', 'exception', 'duplicate', 'resolved', 'ignored'];
const RESOLUTION_TYPES = ['manual_match', 'write_off', 'duplicate_ignored', 'escalated_to_provider'];


/**
 * Reconciliation (Module M11 brief): provider/bank statement import with
 * duplicate-statement detection, the reference/amount/currency/date-
 * tolerance matching engine, the unmatched transaction + exception queue,
 * investigation notes and resolution history, reconciliation reports, and
 * internal ledger reconciliation (reusing M05's per-wallet recomputed-vs-
 * cached-balance check across every wallet).
 */
export function AdminReconciliationPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canView = (user?.roles || []).some((r) => VIEWER_ROLES.includes(r));
  const canOperate = (user?.roles || []).some((r) => OPERATOR_ROLES.includes(r));

  const [importDraft, setImportDraft] = useState({ source: 'provider_statement', providerName: '', fileName: '', csvContent: '' });
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [recordStatusFilter, setRecordStatusFilter] = useState('unmatched');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [resolveDrafts, setResolveDrafts] = useState({});

  const { data: batches, refetch: refetchBatches } = useQuery({
    queryKey: ['admin-reconciliation-batches'],
    queryFn: () => adminFetchReconciliationBatches(),
    enabled: canView,
  });

  const { data: records, refetch: refetchRecords } = useQuery({
    queryKey: ['admin-reconciliation-records', selectedBatchId, recordStatusFilter],
    queryFn: () => adminFetchReconciliationRecords({ batchId: selectedBatchId || undefined, status: recordStatusFilter || undefined }),
    enabled: canView,
  });

  const { data: report } = useQuery({
    queryKey: ['admin-reconciliation-report'],
    queryFn: () => adminFetchReconciliationReport(),
    enabled: canView,
  });

  const internalLedger = useMutation({ mutationFn: adminFetchInternalLedgerReconciliation });

  const importStatement = useMutation({
    mutationFn: () => adminImportStatement(importDraft),
    onSuccess: () => {
      refetchBatches();
      refetchRecords();
      queryClient.invalidateQueries({ queryKey: ['admin-reconciliation-report'] });
    },
  });

  const addNote = useMutation({
    mutationFn: ({ recordId }) => adminAddReconciliationNote(recordId, noteDrafts[recordId]),
    onSuccess: () => refetchRecords(),
  });

  const resolve = useMutation({
    mutationFn: ({ recordId }) => {
      const draft = resolveDrafts[recordId] || {};
      return adminResolveReconciliationRecord(recordId, {
        resolutionType: draft.resolutionType || 'write_off',
        note: draft.note,
        paymentId: draft.paymentId,
      });
    },
    onSuccess: () => refetchRecords(),
  });

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImportDraft((d) => ({ ...d, fileName: file.name, csvContent: String(reader.result) }));
    reader.readAsText(file);
  }

  if (!canView) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Reconciliation</h1>
        <p className="mt-2 text-sm text-danger">Your role does not have access to reconciliation.</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold text-brand-900">Reconciliation</h1>
      <p className="mt-1 text-sm text-ink-500">
        Import provider/bank statements, review matching outcomes, investigate exceptions and the unmatched queue, and
        run internal ledger reconciliation.
      </p>

      {canOperate && (
        <div className="card mt-6">
          <h2 className="text-lg font-semibold text-brand-900">Import a statement</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Source</span>
              <select
                className="input-field"
                value={importDraft.source}
                onChange={(e) => setImportDraft((d) => ({ ...d, source: e.target.value }))}
              >
                <option value="provider_statement">Provider statement</option>
                <option value="bank_statement">Bank statement</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink-700">Provider / bank name</span>
              <input
                className="input-field"
                placeholder="e.g. mobile_money_mgurush, bank_ssipss"
                value={importDraft.providerName}
                onChange={(e) => setImportDraft((d) => ({ ...d, providerName: e.target.value }))}
              />
            </label>
          </div>
          <label className="mt-3 flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">CSV file (columns: reference, amount, currency, date, description)</span>
            <input className="input-field" type="file" accept=".csv,text/csv" onChange={handleFile} />
          </label>
          <label className="mt-3 flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Or paste CSV content</span>
            <textarea
              className="input-field h-28 font-mono text-xs"
              placeholder={'reference,amount,currency,date,description\nMGR-1001,2500.00,SSP,2026-12-27,...'}
              value={importDraft.csvContent}
              onChange={(e) => setImportDraft((d) => ({ ...d, csvContent: e.target.value }))}
            />
          </label>
          <div className="mt-3">
            <Button loading={importStatement.isPending} onClick={() => importStatement.mutate()}>
              Import statement
            </Button>
          </div>
          {importStatement.isError && (
            <p className="mt-2 text-sm text-danger">
              {importStatement.error?.response?.data?.error?.message || 'Import failed'}
            </p>
          )}
          {importStatement.isSuccess && (
            <p className="mt-2 text-sm text-mint-ink">
              Imported {importStatement.data.rowCount} row(s): {importStatement.data.matchedCount} matched,{' '}
              {importStatement.data.exceptionCount} exception(s), {importStatement.data.unmatchedCount} unmatched,{' '}
              {importStatement.data.duplicateCount} duplicate(s).
            </p>
          )}
        </div>
      )}

      <div className="card mt-8">
        <h2 className="text-lg font-semibold text-brand-900">Imported batches</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Imported</th>
              <th className="pb-2">Source</th>
              <th className="pb-2">Provider</th>
              <th className="pb-2">File</th>
              <th className="pb-2 text-right">Rows</th>
              <th className="pb-2 text-right">Matched</th>
              <th className="pb-2 text-right">Exceptions</th>
              <th className="pb-2 text-right">Unmatched</th>
              <th className="pb-2 text-right">Duplicates</th>
              <th className="pb-2">View</th>
            </tr>
          </thead>
          <tbody>
            {(batches || []).map((b) => (
              <tr key={b.id} className={`border-t border-ink-100 ${selectedBatchId === b.id ? 'bg-surface-50' : ''}`}>
                <td className="py-2 text-ink-500">{formatDateTime(b.createdAt)}</td>
                <td className="py-2">{plain(b.source)}</td>
                <td className="py-2 font-medium">{b.providerName}</td>
                <td className="py-2">{b.fileName}</td>
                <td className="figure py-2 text-right">{b.rowCount}</td>
                <td className="figure py-2 text-right">{b.matchedCount}</td>
                <td className="figure py-2 text-right text-danger">{b.exceptionCount}</td>
                <td className="figure py-2 text-right">{b.unmatchedCount}</td>
                <td className="figure py-2 text-right">{b.duplicateCount}</td>
                <td className="py-2">
                  <button className="text-brand-700" onClick={() => setSelectedBatchId(b.id === selectedBatchId ? '' : b.id)}>
                    {selectedBatchId === b.id ? 'Clear' : 'Filter records'}
                  </button>
                </td>
              </tr>
            ))}
            {batches && batches.length === 0 && (
              <tr>
                <td colSpan={10} className="py-4 text-center text-ink-500">
                  No statements imported yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-900">
            Records{selectedBatchId ? ' (filtered to selected batch)' : ''}
          </h2>
          <select className="input-field w-44" value={recordStatusFilter} onChange={(e) => setRecordStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {RECORD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {plain(s)}
              </option>
            ))}
          </select>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-ink-500">
            <tr>
              <th className="pb-2">Reference</th>
              <th className="pb-2 text-right">Amount</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Match / note</th>
              <th className="pb-2">Investigate / resolve</th>
            </tr>
          </thead>
          <tbody>
            {(records || []).map((r) => (
              <tr key={r.id} className="border-t border-ink-100 align-top">
                <td className="py-2 font-medium">{r.externalReference}</td>
                <td className="figure py-2 text-right">
                  {formatCurrency(r.amountMinor, r.currency)}
                </td>
                <td className="py-2">{plain(r.status)}</td>
                <td className="py-2 text-ink-500">
                  {r.matchRuleApplied && <span className="block">{r.matchRuleApplied}</span>}
                  {r.matchNote && <span className="block text-danger">{r.matchNote}</span>}
                  {r.resolution && (
                    <span className="block text-mint-ink">
                      Resolved ({r.resolution.resolutionType}): {r.resolution.note || '—'}
                    </span>
                  )}
                  {(r.investigationNotes || []).map((n, idx) => (
                    <span key={idx} className="mt-1 block text-xs text-ink-400">
                      Note: {n.note}
                    </span>
                  ))}
                </td>
                <td className="py-2">
                  {['unmatched', 'exception', 'duplicate'].includes(r.status) && (
                    <div className="flex flex-col gap-2">
                      <div className="flex gap-2">
                        <input
                          className="input-field"
                          placeholder="Investigation note"
                          value={noteDrafts[r.id] || ''}
                          onChange={(e) => setNoteDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                        />
                        <button className="text-ink-700" onClick={() => addNote.mutate({ recordId: r.id })}>
                          Add note
                        </button>
                      </div>
                      {canOperate && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            className="input-field"
                            value={resolveDrafts[r.id]?.resolutionType || 'write_off'}
                            onChange={(e) =>
                              setResolveDrafts((d) => ({ ...d, [r.id]: { ...d[r.id], resolutionType: e.target.value } }))
                            }
                          >
                            {RESOLUTION_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {plain(t)}
                              </option>
                            ))}
                          </select>
                          {resolveDrafts[r.id]?.resolutionType === 'manual_match' && (
                            <input
                              className="input-field"
                              placeholder="Payment ID"
                              value={resolveDrafts[r.id]?.paymentId || ''}
                              onChange={(e) =>
                                setResolveDrafts((d) => ({ ...d, [r.id]: { ...d[r.id], paymentId: e.target.value } }))
                              }
                            />
                          )}
                          <input
                            className="input-field"
                            placeholder="Resolution note"
                            value={resolveDrafts[r.id]?.note || ''}
                            onChange={(e) => setResolveDrafts((d) => ({ ...d, [r.id]: { ...d[r.id], note: e.target.value } }))}
                          />
                          <button className="text-brand-700" onClick={() => resolve.mutate({ recordId: r.id })}>
                            Resolve
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {records && records.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-ink-500">
                  No records match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="text-lg font-semibold text-brand-900">Reconciliation report (by provider)</h2>
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-ink-500">
              <tr>
                <th className="pb-2">Provider</th>
                <th className="pb-2 text-right">Matched</th>
                <th className="pb-2 text-right">Unmatched</th>
                <th className="pb-2 text-right">Exceptions</th>
                <th className="pb-2 text-right">Duplicates</th>
                <th className="pb-2 text-right">Resolved</th>
              </tr>
            </thead>
            <tbody>
              {(report || []).map((row) => (
                <tr key={row.providerName} className="border-t border-ink-100">
                  <td className="py-2 font-medium">{row.providerName}</td>
                  <td className="figure py-2 text-right">{row.matched}</td>
                  <td className="figure py-2 text-right">{row.unmatched}</td>
                  <td className="figure py-2 text-right text-danger">{row.exception}</td>
                  <td className="figure py-2 text-right">{row.duplicate}</td>
                  <td className="figure py-2 text-right">{row.resolved}</td>
                </tr>
              ))}
              {report && report.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-ink-500">
                    No reconciliation activity yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-brand-900">Internal ledger reconciliation</h2>
          <p className="mt-1 text-sm text-ink-500">
            Recomputes every wallet&apos;s ledger balance from the journal history and compares it against the cached
            figure.
          </p>
          <div className="mt-3">
            <Button variant="secondary" loading={internalLedger.isPending} onClick={() => internalLedger.mutate()}>
              Run check across all wallets
            </Button>
          </div>
          {internalLedger.data && (
            <div className="mt-3 text-sm">
              <p>
                Checked {internalLedger.data.walletsChecked} wallet(s) —{' '}
                <span className={internalLedger.data.mismatchCount === 0 ? 'text-mint-ink' : 'text-danger'}>
                  {internalLedger.data.mismatchCount} mismatch(es)
                </span>
                .
              </p>
              {internalLedger.data.mismatches.length > 0 && (
                <table className="mt-3 w-full">
                  <thead className="text-left text-ink-500">
                    <tr>
                      <th className="pb-2">Wallet</th>
                      <th className="pb-2">Currency</th>
                      <th className="pb-2 text-right">Recomputed</th>
                      <th className="pb-2 text-right">Cached</th>
                    </tr>
                  </thead>
                  <tbody>
                    {internalLedger.data.mismatches.map((m) => (
                      <tr key={m.walletId} className="border-t border-ink-100">
                        <td className="py-2">{m.walletId}</td>
                        <td className="py-2">{m.currency}</td>
                        <td className="figure py-2 text-right">{m.recomputedLedgerMinorUnits}</td>
                        <td className="figure py-2 text-right">{m.cachedLedgerMinorUnits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default AdminReconciliationPage;
