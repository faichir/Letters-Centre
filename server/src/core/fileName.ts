const TITLE =
  /^(?:(?:rt|right)\.?\s+rev(?:erend)?\.?|rev(?:erend)?\.?|bishop|archbishop|apostle|prophet|pastor|dr\.?|prof\.?)\s+/i;

/** "Rt. Rev. John Kipkorir" -> Bishop_John_Kipkorir_Appointment_Letter.docx (de-duplicated with _2, _3 ...). */
export function letterFileName(fullName: string, taken: Set<string>): string {
  let name = fullName.trim();
  while (TITLE.test(name)) name = name.replace(TITLE, '');
  const slug =
    name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Unnamed';
  let n = 1;
  let file: string;
  do {
    file = `Bishop_${slug}${n === 1 ? '' : `_${n}`}_Appointment_Letter.docx`;
    n++;
  } while (taken.has(file.toLowerCase()));
  return file;
}

/** "Bishop_John_Kipkorir_Appointment_Letter.pdf" -> "Bishop John Kipkorir" (used when a name can't be read from the letter). */
export function labelFromFileName(fileName: string): string {
  return (
    fileName
      .replace(/\.[A-Za-z0-9]+$/, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s*[-–]?\s*appointment\s+letter\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim() || fileName
  );
}

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** "Archbishop Antonio Mutimulo" + "Mozambique" -> Invitation_Antonio_Mutimulo_Mozambique.docx (de-duplicated with _2, _3 ...). */
export function invitationFileName(fullName: string, country: string, taken: Set<string>): string {
  let name = fullName.trim();
  while (TITLE.test(name)) name = name.replace(TITLE, '');
  const place = country.trim().replace(/(^|[\s\-/(])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase()); // united kingdom -> United_Kingdom
  const base = ['Invitation', slug(name) || 'Unnamed', slug(place)].filter(Boolean).join('_');
  let n = 1;
  let file: string;
  do {
    file = `${base}${n === 1 ? '' : `_${n}`}.docx`;
    n++;
  } while (taken.has(file.toLowerCase()));
  return file;
}

/** "Pastor Daniel Stückrath" -> Reservation_Daniel_Stuckrath.docx (de-duplicated with _2, _3 ...). */
export function reservationFileName(fullName: string, taken: Set<string>): string {
  let name = fullName.trim();
  while (TITLE.test(name)) name = name.replace(TITLE, '');
  const base = `Reservation_${slug(name) || 'Unnamed'}`;
  let n = 1;
  let file: string;
  do {
    file = `${base}${n === 1 ? '' : `_${n}`}.docx`;
    n++;
  } while (taken.has(file.toLowerCase()));
  return file;
}
