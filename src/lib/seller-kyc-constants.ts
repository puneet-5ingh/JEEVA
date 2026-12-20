/** Client-safe KYC document definitions (no Node-only imports here). */
export const KYC_DOCUMENT_KEYS = ["gstCertificate", "panCard", "addressProof", "cancelledCheque"] as const;
export type KycDocumentKey = (typeof KYC_DOCUMENT_KEYS)[number];

export const KYC_DOCUMENT_LABELS: Record<KycDocumentKey, string> = {
  gstCertificate: "GST registration certificate",
  panCard: "PAN card",
  addressProof: "Address proof",
  cancelledCheque: "Cancelled cheque / bank proof",
};
