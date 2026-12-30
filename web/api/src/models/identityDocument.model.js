import mongoose from 'mongoose';

/**
 * Metadata for an uploaded KYC identity document. The file bytes themselves
 * never live in MongoDB — they're written to private storage
 * (see services/privateStorage.js) and only a storage key is kept here, so
 * a database export/leak alone never exposes document contents, and access
 * always goes through the signed-URL/authorization path.
 */
const identityDocumentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kycCaseId: { type: mongoose.Schema.Types.ObjectId, ref: 'KycCase', default: null },
    docType: {
      type: String,
      enum: [
        'national_id',
        'passport',
        'drivers_license',
        'proof_of_address',
        'selfie',
        // M08 merchant KYB document types — reuse this same upload/signed-
        // access pipeline rather than a parallel one (see constants/merchants.js).
        'business_registration_certificate',
        'tax_registration_certificate',
        'proof_of_business_address',
        'owner_identity_document',
      ],
      required: true,
    },
    storageKey: { type: String, required: true }, // opaque reference into private storage, never a public path
    originalFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const IdentityDocument =
  mongoose.models.IdentityDocument || mongoose.model('IdentityDocument', identityDocumentSchema);
export default IdentityDocument;
