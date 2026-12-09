export type LetterKind = 'appointment' | 'invitation' | 'reservation';
export const KINDS: LetterKind[] = ['appointment', 'invitation', 'reservation'];
export const KIND_INFO: Record<LetterKind, { tab: string; sub: string; blurb: string; icon: 'doc' | 'mail' | 'calendar'; title: string; people: string; search: string; importHint: string; templateTitle: string }> = {
  appointment: {
    tab: 'Appointments', sub: 'Bishop appointments', icon: 'doc', blurb: 'Personalised appointment letters: each Bishop’s name, postal address and appointed region(s).', title: 'Appointment Letters', people: 'Bishops',
    search: 'Search any Bishop by name, P.O. Box, town or region…',
    importHint: 'Columns: Full Name · P.O. Box · Town · Region of Residence · Appointed Region(s). Separate several regions with a semicolon (;).',
    templateTitle: 'Upload your official appointment letter (.docx)',
  },
  invitation: {
    tab: 'Invitations', sub: 'Guest invitations', icon: 'mail', blurb: 'Invitation letters for guests: only the name and the country change.', title: 'Invitation Letters', people: 'guests',
    search: 'Search any guest by name or country…',
    importHint: 'Two columns only: Full Name and Country. The title (Archbishop, Bishop…) goes in Full Name exactly as it should print.',
    templateTitle: 'Upload your invitation letter (.docx)',
  },
  reservation: {
    tab: 'Reservations', sub: 'Hotel reservations', icon: 'calendar', blurb: 'Hotel reservation letters: only the guest’s name changes.', title: 'Reservation Letters', people: 'guests',
    search: 'Search any guest by name…',
    importHint: 'One column only: Full Name (the column heading can also be Name or Names). Put the title exactly as it should print.',
    templateTitle: 'Upload your reservation letter (.docx)',
  },
};
export interface Issue { code: string; severity: 'error' | 'warning'; message: string }
export interface LetterInfo { status: 'generated' | 'failed' | 'outdated'; fileName: string; error?: string; generatedAt: string; pdf?: boolean; pdfError?: string; printedAt?: string }
export interface RecipientView {
  id: string;
  sourceRow: number;
  fullName: string;
  poBox: string;
  town: string;
  residenceRegion: string;
  appointedRegions: string[];
  country?: string;
  city?: string;
  issues: Issue[];
  address: { poBox: string; town: string; townSource: 'sheet' | 'mapping' | 'none'; lines: string[] };
  regions: string[];
  letter: LetterInfo | null;
}
export interface UploadView { id: string; name: string; fileName: string; kind: 'docx' | 'pdf'; pdf: boolean; pdfError?: string; uploadedAt: string; printedAt?: string }
export interface UploadResult { added: number; duplicates: number; rejected: { file: string; reason: string }[] }
export interface Settings { regionTownMap: Record<string, string>; addressLayout: 'two-line' | 'one-line' }
export interface Detection { nameText: string; addressText: string[]; regionText: string }
export interface Overview {
  kind: LetterKind;
  template: { name: string; detection: Detection } | null;
  recipients: RecipientView[];
  uploads: UploadView[];
  settings: Settings;
}
export interface Summary { total: number; generated: number; skipped: number; attention: number; failed: number; pdfFailed: number }
export type StepId = 'dashboard' | 'template' | 'import' | 'review' | 'preview' | 'generate';

export const hasErrors = (r: RecipientView) => r.issues.some((i) => i.severity === 'error');
export function stats(rs: RecipientView[]) {
  return {
    total: rs.length,
    attention: rs.filter(hasErrors).length,
    ready: rs.filter((r) => !hasErrors(r)).length,
    generated: rs.filter((r) => r.letter?.status === 'generated').length,
    outdated: rs.filter((r) => r.letter?.status === 'outdated').length,
    failed: rs.filter((r) => r.letter?.status === 'failed').length,
    printed: rs.filter((r) => r.letter?.status === 'generated' && r.letter.printedAt).length,
  };
}
