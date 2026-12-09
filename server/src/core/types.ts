export type Severity = 'error' | 'warning';
export interface Issue { code: string; severity: Severity; message: string }

export interface Recipient {
  id: string;
  sourceRow: number;
  fullName: string;
  poBox: string;
  town: string;
  residenceRegion: string;
  /** Appointed regions exactly as entered (standardised only when a letter is built). */
  appointedRegions: string[];
  /** Invitation letters: the guest's country (required) and city (optional). */
  country?: string;
  city?: string;
  issues: Issue[];
}

export type AddressLayout = 'two-line' | 'one-line';
export interface Settings {
  /** Region of residence -> town, used only when a row has no P.O. Box and no town. */
  regionTownMap: Record<string, string>;
  /** two-line: "P.O. BOX 125," then "KABARNET." one-line: "P.O. BOX 125,KABARNET." */
  addressLayout: AddressLayout;
}
export const DEFAULT_SETTINGS: Settings = { regionTownMap: {}, addressLayout: 'two-line' };

/** A finished letter (Word or PDF) uploaded by the user, to be previewed and printed with the others. */
export interface UploadedLetter {
  id: string;
  /** Recipient name read from the letter, or the file name. */
  name: string;
  fileName: string;
  kind: 'docx' | 'pdf';
  hash: string;
  /** A printable PDF exists (for a .pdf upload it is the file itself). */
  pdf: boolean;
  pdfError?: string;
  uploadedAt: string;
  printedAt?: string;
}

export interface LetterRecord {
  recipientId: string;
  fileName: string;
  status: 'generated' | 'failed';
  error?: string;
  generatedAt: string;
  fingerprint: string;
  /** A PDF copy exists next to the Word file. */
  pdf?: boolean;
  pdfError?: string;
  /** Which PDF layout produced the PDF. Older PDFs are hidden and rebuilt on the next Generate. */
  pdfVersion?: number;
  /** Set when the user marks the letter as printed; cleared automatically if the letter is regenerated. */
  printedAt?: string;
}
