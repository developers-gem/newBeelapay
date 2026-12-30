import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateTime } from '@beelapay/shared/format';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { EmptyState, SuccessState } from '../../components/States.jsx';
import { uploadDocument, fetchDocuments, submitKyc, fetchKycStatus } from './kyc.api.js';

const DOC_TYPES = [
  { value: 'national_id', label: 'National ID' },
  { value: 'passport', label: 'Passport' },
  { value: 'drivers_license', label: "Driver's license" },
  { value: 'proof_of_address', label: 'Proof of address' },
  { value: 'selfie', label: 'Selfie' },
];

const DOC_TYPE_LABEL = Object.fromEntries(DOC_TYPES.map((t) => [t.value, t.label]));

export function KycPage() {
  const queryClient = useQueryClient();
  const [docType, setDocType] = useState('national_id');
  const [file, setFile] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const { data: documents } = useQuery({ queryKey: ['kyc-documents'], queryFn: fetchDocuments });
  const { data: status } = useQuery({ queryKey: ['kyc-status'], queryFn: fetchKycStatus });

  const upload = useMutation({
    mutationFn: uploadDocument,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kyc-documents'] });
      setFile(null);
    },
  });

  const submit = useMutation({
    mutationFn: submitKyc,
    onSuccess: (result) => {
      queryClient.setQueryData(['kyc-status'], result);
      setSelectedIds([]);
    },
  });

  const onUpload = (e) => {
    e.preventDefault();
    if (!file) return;
    upload.mutate({ docType, file });
  };

  const toggleSelected = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const canSubmit = selectedIds.length > 0 && !submit.isPending;

  return (
    <AppShell>
      <PageHeader
        title="Identity check"
        description="Upload a government-issued ID and a selfie so we can verify your identity. Documents are stored privately and reviewed by our compliance team."
      />

      <div className="mt-6 section-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-900">Current status</h2>
          <Badge status={status?.status || 'not_submitted'} />
        </div>
        {status?.reviewerNotes && <p className="mt-2 text-sm text-ink-500">{status.reviewerNotes}</p>}

        {submit.isSuccess && (
          <div className="mt-4">
            <SuccessState
              title="Submitted for review"
              description="Your documents are now with our compliance team. We'll update your status here as soon as it changes."
            />
          </div>
        )}

        {status?.history?.length > 0 && (
          <ol className="mt-4 flex flex-col gap-2 border-l-2 border-ink-100 pl-4">
            {status.history.map((entry, idx) => (
              <li key={idx} className="text-sm text-ink-500">
                <Badge status={entry.status} />
                <span className="ml-2">{formatDateTime(entry.changedAt)}</span>
                {entry.note && <span className="block text-xs text-ink-400">{entry.note}</span>}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="section-card">
          <h2 className="text-lg font-semibold text-brand-900">Upload a document</h2>
          <form className="mt-4 flex flex-col gap-4" onSubmit={onUpload}>
            <div>
              <label htmlFor="docType" className="mb-1.5 block text-sm font-medium text-ink-700">
                Document type
              </label>
              <select
                id="docType"
                className="input-field"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="file" className="mb-1.5 block text-sm font-medium text-ink-700">
                File (JPEG, PNG or PDF)
              </label>
              <input
                id="file"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                className="input-field"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            {upload.isError && (
              <p className="text-sm text-danger">
                {upload.error?.response?.data?.error?.message || 'Upload failed.'}
              </p>
            )}
            <Button type="submit" loading={upload.isPending} disabled={!file}>
              Upload
            </Button>
          </form>
        </div>

        <div className="section-card">
          <h2 className="text-lg font-semibold text-brand-900">Your documents</h2>
          <p className="mt-1 text-sm text-ink-500">Select the documents to include in your submission.</p>
          {documents?.length === 0 ? (
            <EmptyState title="No documents uploaded yet" description="Upload a document on the left to get started." />
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {documents?.map((doc) => (
                <li
                  key={doc.id}
                  className={`flex items-center gap-3 rounded-md border p-3 transition ${
                    selectedIds.includes(doc.id) ? 'border-brand-500 bg-mint-100/50' : 'border-ink-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500"
                    checked={selectedIds.includes(doc.id)}
                    onChange={() => toggleSelected(doc.id)}
                  />
                  <div>
                    <p className="text-sm font-medium text-ink-900">{DOC_TYPE_LABEL[doc.docType] || doc.docType}</p>
                    <p className="text-xs text-ink-500">{doc.originalFilename}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {submit.isError && (
            <p className="mt-3 text-sm text-danger">
              {submit.error?.response?.data?.error?.message || 'Submission failed.'}
            </p>
          )}
          <Button className="mt-4" disabled={!canSubmit} onClick={() => submit.mutate(selectedIds)}>
            Submit for review
          </Button>
        </div>
      </div>
    </AppShell>
  );
}

export default KycPage;
