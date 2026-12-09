import { addressLines, resolveAddress } from './address.js';
import { invitationFileName, letterFileName, reservationFileName } from './fileName.js';
import { inviteeSampleWorkbook, namesSampleWorkbook, parseInvitees, parseNames, parseRecipients, sampleWorkbook } from './importer.js';
import { applyInvitation, detectInvitation, invitationFields, type InvitationFields } from './invitationXml.js';
import { toFields } from './letterFields.js';
import { applyReservation, detectReservation, reservationFields, type ReservationFields } from './reservationXml.js';
import { applyFields, detect, type Detection, type LetterFields } from './letterXml.js';
import { standardiseAll } from './regions.js';
import type { Recipient, Settings } from './types.js';
import { validateAll, validateInvites, validateNames } from './validate.js';

export type LetterKind = 'appointment' | 'invitation' | 'reservation';

/** What the screen shows for a record: the address lines and region text exactly as they will print. */
export interface Described {
  address: { poBox: string; town: string; townSource: 'sheet' | 'mapping' | 'none'; lines: string[] };
  regions: string[];
}

/** Everything that differs between letter types. The rest of the app (generate, PDF, print, upload) is shared. */
export interface Engine {
  kind: LetterKind;
  label: string;
  /** ZIP download name, e.g. Invitation_Letters */
  zipName: string;
  sampleFile: string;
  parse(buf: Buffer, fileName: string): Promise<Recipient[]>;
  sample(): Promise<Buffer>;
  validate(list: Recipient[], settings: Settings): void;
  /** What goes into the letter (also drives "outdated" detection). */
  fields(r: Recipient, settings: Settings): unknown;
  describe(r: Recipient, settings: Settings): Described;
  fileName(r: Recipient, taken: Set<string>): string;
  /** Finds the spots to replace in word/document.xml. Throws TemplateError if the template has a different shape. */
  inspect(xml: string): Detection;
  apply(xml: string, fields: unknown): string;
}

export const appointmentEngine: Engine = {
  kind: 'appointment',
  label: 'Appointment',
  zipName: 'Bishop_Appointment_Letters',
  sampleFile: 'Bishops_Sample_Template.xlsx',
  parse: parseRecipients,
  sample: sampleWorkbook,
  validate: validateAll,
  fields: (r, s) => toFields(r, s),
  describe: (r, s) => {
    const a = resolveAddress(r, s);
    return { address: { ...a, lines: addressLines(a, s.addressLayout) }, regions: standardiseAll(r.appointedRegions) };
  },
  fileName: (r, taken) => letterFileName(r.fullName, taken),
  inspect: detect,
  apply: (xml, f) => applyFields(xml, f as LetterFields),
};

export const invitationEngine: Engine = {
  kind: 'invitation',
  label: 'Invitation',
  zipName: 'Invitation_Letters',
  sampleFile: 'Invitation_Guests_Sample_Template.xlsx',
  parse: parseInvitees,
  sample: inviteeSampleWorkbook,
  validate: (list) => validateInvites(list),
  fields: (r) => invitationFields(r),
  describe: (r) => {
    const f = invitationFields(r);
    return { address: { poBox: '', town: r.city ?? '', townSource: 'sheet', lines: f.placeLine ? [f.placeLine] : [] }, regions: [] };
  },
  fileName: (r, taken) => invitationFileName(r.fullName, r.country ?? '', taken),
  inspect: detectInvitation,
  apply: (xml, f) => applyInvitation(xml, f as InvitationFields),
};

export const reservationEngine: Engine = {
  kind: 'reservation',
  label: 'Reservation',
  zipName: 'Reservation_Letters',
  sampleFile: 'Reservation_Guests_Sample_Template.xlsx',
  parse: parseNames,
  sample: namesSampleWorkbook,
  validate: (list) => validateNames(list),
  fields: (r) => reservationFields(r),
  describe: (r) => {
    const f = reservationFields(r);
    return { address: { poBox: '', town: '', townSource: 'sheet', lines: f.nameLine ? [`NAME: ${f.nameLine}`] : [] }, regions: [] };
  },
  fileName: (r, taken) => reservationFileName(r.fullName, taken),
  inspect: detectReservation,
  apply: (xml, f) => applyReservation(xml, f as ReservationFields),
};
