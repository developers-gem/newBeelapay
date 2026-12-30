import React, { useState } from 'react';
import { plain } from '../../components/labels.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { useToast } from '../../components/Toast.jsx';
import { uploadDocument, fetchDocuments } from '../kyc/kyc.api.js';
import { useMerchant } from './useMerchant.js';
import { MerchantNavTabs } from './MerchantNavTabs.jsx';
import { NoMerchantYet } from './NoMerchantYet.jsx';
import { KYB_STATUS_COPY, ACCOUNT_STATUS_COPY } from './merchantStatusCopy.js';
import { updateMerchantProfile, submitMerchantKyb } from './merchants.api.js';

const BUSINESS_CATEGORIES = ['retail', 'hospitality', 'transport', 'utilities', 'agriculture', 'services', 'other'];

const KYB_DOC_TYPES = [
  { value: 'business_registration_certificate', label: 'Business registration certificate' },
  { value: 'tax_registration_certificate', label: 'Tax registration certificate' },
  { value: 'proof_of_business_address', label: 'Proof of business address' },
  { value: 'owner_identity_document', label: "Owner's identity document" },
];

/** Business profile (Phase I brief): editable profile fields + KYB document upload/submission. */
export function MerchantProfilePage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { merchant, merchantId } = useMerchant();
  const [profileDraft, setProfileDraft] = useState(null);
  const [kybDocType, setKybDocType] = useState(KYB_DOC_TYPES[0].value);
  const [kybFile, setKybFile] = useState(null);
  const [selectedKybDocIds, setSelectedKybDocIds] = useState([]);

  const { data: documents } = useQuery({ queryKey: ['kyc-documents'], queryFn: fetchDocuments, enabled: Boolean(merchantId) });

  const saveProfile = useMutation({
    mutationFn: () => updateMerchantProfile(merchantId, profileDraft),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchants'] });
      setProfileDraft(null);
      showToast({ tone: 'success', message: 'Business profile updated.' });
    },
  });

  const upload = useMutation({
    mutationFn: uploadDocument,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kyc-documents'] });
      setKybFile(null);
      showToast({ tone: 'success', message: 'Document uploaded.' });
    },
  });

  const submitKyb = useMutation({
    mutationFn: () => submitMerchantKyb(merchantId, selectedKybDocIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchants'] });
      setSelectedKybDocIds([]);
      showToast({ tone: 'success', message: 'Sent for the business check.' });
    },
  });

  if (!merchant) {
    return (
      <AppShell>
        <h1 className="text-2xl font-semibold text-brand-900">Business profile</h1>
        <MerchantNavTabs />
        <NoMerchantYet />
      </AppShell>
    );
  }

  const kybCopy = KYB_STATUS_COPY[merchant.kybStatus] || KYB_STATUS_COPY.not_submitted;
  const statusCopy = ACCOUNT_STATUS_COPY[merchant.status] || ACCOUNT_STATUS_COPY.pending_approval;
  const merchantDocuments = (documents || []).filter((d) => KYB_DOC_TYPES.some((t) => t.value === d.docType));
  const profile = profileDraft || {
    businessName: merchant.businessName,
    businessCategory: merchant.businessCategory,
    contactPhone: merchant.contactPhone,
    contactEmail: merchant.contactEmail || '',
    address: merchant.address || '',
  };

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-brand-900">Business profile</h1>
        <div className="flex gap-4 text-sm">
          <span>
            Account: <span className={`font-semibold ${statusCopy.tone}`}>{statusCopy.label}</span>
          </span>
          <span>
            Business check: <span className={`font-semibold ${kybCopy.tone}`}>{kybCopy.label}</span>
          </span>
        </div>
      </div>
      <MerchantNavTabs />

      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-brand-900">Profile details</h2>
        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveProfile.mutate();
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Business name</span>
            <input className="input-field" value={profile.businessName} onChange={(e) => setProfileDraft({ ...profile, businessName: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Business category</span>
            <select className="input-field" value={profile.businessCategory} onChange={(e) => setProfileDraft({ ...profile, businessCategory: e.target.value })}>
              {BUSINESS_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {plain(c)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Contact phone</span>
            <input className="input-field" value={profile.contactPhone} onChange={(e) => setProfileDraft({ ...profile, contactPhone: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink-700">Contact email</span>
            <input className="input-field" type="email" value={profile.contactEmail} onChange={(e) => setProfileDraft({ ...profile, contactEmail: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-medium text-ink-700">Address</span>
            <input className="input-field" value={profile.address} onChange={(e) => setProfileDraft({ ...profile, address: e.target.value })} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" loading={saveProfile.isPending} disabled={!profileDraft}>
              Save changes
            </Button>
            {saveProfile.isError && <span className="ml-3 text-sm text-danger">{saveProfile.error?.friendlyMessage || 'Could not save'}</span>}
          </div>
        </form>
      </div>

      {(merchant.kybStatus === 'not_submitted' || merchant.kybStatus === 'additional_info_required') && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card">
            <h2 className="text-lg font-semibold text-brand-900">Upload a business document</h2>
            <form
              className="mt-4 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (kybFile) upload.mutate({ docType: kybDocType, file: kybFile });
              }}
            >
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-ink-700">Document type</span>
                <select className="input-field" value={kybDocType} onChange={(e) => setKybDocType(e.target.value)}>
                  {KYB_DOC_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-ink-700">File (JPEG, PNG or PDF)</span>
                <input type="file" accept="image/jpeg,image/png,application/pdf" className="input-field" onChange={(e) => setKybFile(e.target.files?.[0] || null)} />
              </label>
              {upload.isError && <p className="text-sm text-danger">{upload.error?.friendlyMessage || 'Upload failed.'}</p>}
              <Button type="submit" loading={upload.isPending} disabled={!kybFile}>
                Upload
              </Button>
            </form>
          </div>
          <div className="card">
            <h2 className="text-lg font-semibold text-brand-900">Send for the business check</h2>
            <ul className="mt-4 flex flex-col gap-2">
              {merchantDocuments.map((doc) => (
                <li key={doc.id} className="flex items-center gap-3 rounded-md border border-ink-100 p-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500"
                    checked={selectedKybDocIds.includes(doc.id)}
                    onChange={() => setSelectedKybDocIds((prev) => (prev.includes(doc.id) ? prev.filter((x) => x !== doc.id) : [...prev, doc.id]))}
                  />
                  <div>
                    <p className="text-sm font-medium text-ink-900">{KYB_DOC_TYPES.find((t) => t.value === doc.docType)?.label || doc.docType}</p>
                    <p className="text-xs text-ink-500">{doc.originalFilename}</p>
                  </div>
                </li>
              ))}
              {merchantDocuments.length === 0 && <li className="text-sm text-ink-500">No business documents uploaded yet.</li>}
            </ul>
            {submitKyb.isError && <p className="mt-3 text-sm text-danger">{submitKyb.error?.friendlyMessage || 'Submission failed.'}</p>}
            <Button className="mt-4" disabled={selectedKybDocIds.length === 0 || submitKyb.isPending} onClick={() => submitKyb.mutate()}>
              Submit for review
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default MerchantProfilePage;
