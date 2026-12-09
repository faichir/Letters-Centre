import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addressLines, cleanPoBox, resolveAddress } from '../src/core/address.js';
import { invitationFileName, labelFromFileName, letterFileName, reservationFileName } from '../src/core/fileName.js';
import { applyReservation, detectReservation, reservationFields } from '../src/core/reservationXml.js';
import { applyInvitation, detectInvitation, invitationFields } from '../src/core/invitationXml.js';
import { applyFields, detect, forLibreOffice, readRecipientName } from '../src/core/letterXml.js';
import { splitRegions, standardiseAll, standardiseRegion } from '../src/core/regions.js';
import { DEFAULT_SETTINGS, type Recipient } from '../src/core/types.js';
import { hasErrors, validateAll, validateInvites, validateNames } from '../src/core/validate.js';

const xml = readFileSync(new URL('./fixtures/document.xml', import.meta.url), 'utf8');
const rec = (o: Partial<Recipient>): Recipient => ({
  id: Math.random().toString(), sourceRow: 2, fullName: 'Bishop A', poBox: '', town: '', residenceRegion: '',
  appointedRegions: ['Kabarnet Main Altar'], issues: [], ...o,
});

test('Main Altar -> REGION, geographic name untouched', () => {
  assert.equal(standardiseRegion('Kabarnet Main Altar'), 'Kabarnet Region');
  assert.equal(standardiseRegion('  NAKURU   main altar '), 'Nakuru Region');
  assert.equal(standardiseRegion('kitale region'), 'Kitale Region');
  assert.equal(standardiseRegion('Kabarnet'), 'Kabarnet Region', 'Region is added when the sheet has only the place name');
  assert.equal(standardiseRegion('  trans-nzoia '), 'Trans-Nzoia Region');
  assert.equal(standardiseRegion('Kabarnet Region'), 'Kabarnet Region', 'never doubled');
  assert.equal(standardiseRegion('Main Altar'), 'Region', 'still flagged by validation (no place name)');
  assert.equal(standardiseRegion(''), '');
  assert.equal(standardiseRegion('Trans-Nzoia Main Altar'), 'Trans-Nzoia Region');
  assert.equal(standardiseRegion("MURANG'A MAIN ALTAR"), "Murang'a Region");
  assert.deepEqual(standardiseAll(['Kabarnet Main Altar', 'KABARNET REGION', 'kabarnet']), ['Kabarnet Region']);
});

test('regions split on ; | newline but never on commas', () => {
  assert.deepEqual(splitRegions('A Main Altar; B Main Altar\nC Main Altar'), ['A Main Altar', 'B Main Altar', 'C Main Altar']);
  assert.deepEqual(splitRegions('Kabarnet, Baringo Main Altar'), ['Kabarnet, Baringo Main Altar']);
});

test('address rules', () => {
  assert.equal(cleanPoBox('P.O. Box 125'), '125');
  assert.equal(cleanPoBox('N/A'), '');
  const a = resolveAddress({ poBox: '125', town: 'Kabarnet', residenceRegion: '' }, DEFAULT_SETTINGS);
  assert.deepEqual(addressLines(a, 'two-line'), ['P.O. BOX 125,', 'KABARNET.']);
  assert.deepEqual(addressLines(a, 'one-line'), ['P.O. BOX 125,KABARNET.']);
  const b = resolveAddress(
    { poBox: '', town: '', residenceRegion: 'Kabarnet Main Altar' },
    { ...DEFAULT_SETTINGS, regionTownMap: { 'Kabarnet Main Altar': 'Kabarnet' } },
  );
  assert.deepEqual(addressLines(b, 'two-line'), ['KABARNET.']);
  assert.deepEqual(addressLines({ poBox: '4273-40103', town: 'Katito.', townSource: 'sheet' }, 'two-line'), ['P.O. BOX 4273-40103,', 'KATITO.']);
  assert.deepEqual(addressLines({ poBox: '88', town: '', townSource: 'none' }, 'two-line'), ['P.O. BOX 88.']);
  assert.deepEqual(addressLines({ poBox: '', town: '', townSource: 'none' }, 'two-line'), []);
});

test('template is detected by structure', () => {
  const d = detect(xml);
  assert.equal(d.nameText, 'BISHOP PAUL OGAM,');
  assert.deepEqual(d.addressText, ['P.O BOX.', 'KAPCHEROP']);
  assert.equal(d.regionText, 'Kodete Region');
});

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

test('letter: only the three spots change; everything else is byte-identical', () => {
  const out = applyFields(xml, {
    nameLine: 'RT. REV. DANIEL KIPTOO',
    addressLines: ['P.O. BOX 88', 'ELDORET'],
    regions: ['ELDORET REGION', 'KITALE REGION', 'KERICHO REGION'],
  });
  const nameAt = xml.indexOf('<w:t>BISHOP PAUL OGAM');
  assert.equal(out.slice(0, nameAt), xml.slice(0, nameAt), 'letterhead/header untouched');
  const tail = ' under the following terms and conditions';
  assert.equal(out.slice(out.indexOf(tail)), xml.slice(xml.indexOf(tail)), 'rest of letter untouched');
  assert.equal(
    count(out, /<w:p[ >]/g) - count(out, /<\/w:p>/g),
    count(xml, /<w:p[ >]/g) - count(xml, /<\/w:p>/g),
  );
  const d = detect(out);
  assert.equal(d.nameText, 'RT. REV. DANIEL KIPTOO,');
  assert.equal(d.addressText[0], 'P.O. BOX 88');
  assert.equal(d.regionText, 'ELDORET REGION, KITALE REGION and KERICHO REGION');
});

test('letter: one address line removes the spare paragraph; regions bold, joiners plain', () => {
  const out = applyFields(xml, { nameLine: 'BISHOP PETER', addressLines: ['NAKURU'], regions: ['NAKURU REGION', 'KERICHO REGION'] });
  assert.equal(count(out, /KAPCHEROP|P\.O BOX\./g), 0);
  const runWith = (text: string) => {
    const i = out.indexOf(`<w:t xml:space="preserve">${text}</w:t>`);
    assert.ok(i > 0, `${text} present`);
    return out.slice(out.lastIndexOf('<w:r', i), out.indexOf('</w:r>', i));
  };
  assert.ok(runWith('NAKURU REGION').includes('<w:b/>'), 'region is bold');
  assert.ok(runWith('KERICHO REGION').includes('<w:b/>'), 'region is bold');
  assert.ok(!runWith(' and ').includes('<w:b/>'), 'the word "and" is not bold');
});

test('letter: & and < are escaped', () => {
  const out = applyFields(xml, { nameLine: 'A & B <C>', addressLines: ['X'], regions: ['Y REGION'] });
  assert.ok(out.includes('A &amp; B &lt;C&gt;'));
});

test('validation: missing data, duplicates, same name', () => {
  const list = [
    rec({ fullName: 'Bishop A', town: 'X' }),
    rec({ fullName: 'bishop  a', town: 'X', sourceRow: 3 }),
    rec({ fullName: '', town: 'X', sourceRow: 4 }),
    rec({ fullName: 'Bishop B', appointedRegions: [], town: 'X', sourceRow: 5 }),
    rec({ fullName: 'Bishop C', sourceRow: 6 }),
    rec({ fullName: 'Bishop D', town: 'X', sourceRow: 7 }),
    rec({ fullName: 'Bishop D', town: 'Y', appointedRegions: ['Nakuru Main Altar'], sourceRow: 8 }),
  ];
  validateAll(list, DEFAULT_SETTINGS);
  const codes = list.map((r) => r.issues.map((i) => i.code));
  assert.deepEqual(codes[0], []);
  assert.deepEqual(codes[1], ['duplicate']);
  assert.deepEqual(codes[2], ['missing_name']);
  assert.deepEqual(codes[3], ['missing_regions']);
  assert.deepEqual(codes[4], ['missing_address']);
  assert.ok(list[5].issues.some((i) => i.code === 'same_name') && !hasErrors(list[5]));
});

test('file names', () => {
  const taken = new Set<string>();
  const a = letterFileName('Rt. Rev. John Kipkorir', taken);
  taken.add(a.toLowerCase());
  assert.equal(a, 'Bishop_John_Kipkorir_Appointment_Letter.docx');
  assert.equal(letterFileName('Bishop John Kipkorir', taken), 'Bishop_John_Kipkorir_2_Appointment_Letter.docx');
  assert.equal(letterFileName('Rt. Rev. Dr. Zoë Ng\u2019ang\u2019a', new Set()), 'Bishop_Zoe_Ng_ang_a_Appointment_Letter.docx');
});

test('PDF-only layout fix: removes the wrap and the line-relative anchor, changes no text, leaves the Word xml alone', () => {
  assert.ok(xml.includes('<wp:wrapThrough') && xml.includes('relativeFrom="line"'), 'template really has both');
  const fixed = forLibreOffice(xml);
  assert.ok(!fixed.includes('<wp:wrapThrough') && !fixed.includes('relativeFrom="line"'));
  assert.ok(fixed.includes('<wp:wrapNone/>') && fixed.includes('relativeFrom="paragraph"'));
  assert.deepEqual(detect(fixed), detect(xml), 'letter text and the replaceable spots are unchanged');
  assert.equal(forLibreOffice(fixed), fixed, 'idempotent');
  const letter = applyFields(xml, { nameLine: 'A', addressLines: ['B.'], regions: ['C Region'] });
  assert.ok(letter.includes('relativeFrom="line"'), 'applyFields (the Word file) is unaffected');
});

test('uploads: recipient name is read from any finished letter (any number of address lines)', () => {
  assert.equal(readRecipientName(xml), 'BISHOP PAUL OGAM');
  const two = applyFields(xml, { nameLine: 'BISHOP GEOFFREY ONDITI ONDIEK', addressLines: ['P.O. BOX 4273-40103,', 'KATITO.'], regions: ['Katito Region'] });
  assert.equal(readRecipientName(two), 'BISHOP GEOFFREY ONDITI ONDIEK');
  const one = applyFields(xml, { nameLine: 'BISHOP PETER', addressLines: ['NAKURU.'], regions: ['Nakuru Region'] });
  assert.equal(readRecipientName(one), 'BISHOP PETER');
  assert.equal(readRecipientName('<w:p><w:r><w:t>not a letter</w:t></w:r></w:p>'), null);
});

test('uploads: label from file name', () => {
  assert.equal(labelFromFileName('Bishop_John_Kipkorir_Appointment_Letter.pdf'), 'Bishop John Kipkorir');
  assert.equal(labelFromFileName('Bishop John Kipkorir - Appointment Letter.docx'), 'Bishop John Kipkorir');
  assert.equal(labelFromFileName('scan001.pdf'), 'scan001');
});

// ---------------- Invitation letters ----------------
const invXml = readFileSync(new URL('./fixtures/invitation-document.xml', import.meta.url), 'utf8');

test('invitation: template is detected by structure (name, fixed C/O line, city+country)', () => {
  const d = detectInvitation(invXml);
  assert.equal(d.nameText, 'ARCHBISHOP ANTONIO MUTIMULO,');
  assert.deepEqual(d.addressText, ['C/O REPENTANCE & HOLINESS,', 'MAPUTO, MOZAMBIQUE.']);
});

test('invitation: fields (names/places uppercase, country-only when no city, never guessed)', () => {
  assert.deepEqual(invitationFields({ fullName: 'Archbishop Antonio Mutimulo', city: 'Maputo', country: 'Mozambique' }), { nameLine: 'ARCHBISHOP ANTONIO MUTIMULO', placeLine: 'MAPUTO, MOZAMBIQUE.' });
  assert.deepEqual(invitationFields({ fullName: 'Bishop John Smith,', country: ' united kingdom. ' }), { nameLine: 'BISHOP JOHN SMITH', placeLine: 'UNITED KINGDOM.' });
  assert.equal(invitationFields({ fullName: 'Bishop X', city: 'Kampala' }).placeLine, '', 'no country -> empty (validation blocks it)');
});

test('invitation: only the name and place change; the C/O line and everything else are byte-identical', () => {
  const out = applyInvitation(invXml, invitationFields({ fullName: 'Rt. Rev. Grace Mwangi', city: 'Kampala', country: 'Uganda' }));
  const d = detectInvitation(out);
  assert.equal(d.nameText, 'RT. REV. GRACE MWANGI,', 'template comma kept');
  assert.equal(d.addressText[0], 'C/O REPENTANCE & HOLINESS,');
  assert.equal(d.addressText[1], 'KAMPALA, UGANDA.');
  const nameAt = invXml.lastIndexOf('<w:t', invXml.indexOf('ARCHBISHOP ANTONIO MUTIMULO')); // start of the name's own <w:t> tag
  assert.equal(out.slice(0, nameAt), invXml.slice(0, nameAt), 'letterhead/date untouched');
  const tail = 'Praise THE LORD JESUS,';
  assert.equal(out.slice(out.indexOf(tail)), invXml.slice(invXml.indexOf(tail)), 'body, signature and footer table untouched');
  assert.ok(out.includes('<w:b/>'), 'still bold');
  const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
  assert.equal(count(out, /<w:p[ >]/g) - count(out, /<\/w:p>/g), count(invXml, /<w:p[ >]/g) - count(invXml, /<\/w:p>/g));
});

test('invitation: & in a name is escaped; PDF layout fix also applies to this letterhead', () => {
  assert.ok(applyInvitation(invXml, { nameLine: 'A & B', placeLine: 'KENYA.' }).includes('A &amp; B,'));
  assert.ok(invXml.includes('relativeFrom="line"') && !forLibreOffice(invXml).includes('relativeFrom="line"'));
});

test('invitation: validation needs name + country; duplicates and same-name warnings', () => {
  const g = (o: Partial<Recipient>): Recipient => ({ id: Math.random().toString(), sourceRow: 2, fullName: 'Bishop A', poBox: '', town: '', residenceRegion: '', appointedRegions: [], country: 'Kenya', city: '', issues: [], ...o });
  const list = [g({}), g({ fullName: 'bishop  a', sourceRow: 3 }), g({ fullName: '', sourceRow: 4 }), g({ country: '', sourceRow: 5, fullName: 'Bishop B' }), g({ fullName: 'Bishop C', sourceRow: 6 }), g({ fullName: 'Bishop C', country: 'Uganda', sourceRow: 7 })];
  validateInvites(list);
  const codes = list.map((r) => r.issues.map((i) => i.code));
  assert.deepEqual(codes[0], []);
  assert.deepEqual(codes[1], ['duplicate']);
  assert.deepEqual(codes[2], ['missing_name']);
  assert.deepEqual(codes[3], ['missing_country']);
  assert.ok(list[4].issues.some((i) => i.code === 'same_name') && !hasErrors(list[4]));
});

test('invitation: file names', () => {
  const taken = new Set<string>();
  const a = invitationFileName('Archbishop Antonio Mutimulo', 'Mozambique', taken);
  taken.add(a.toLowerCase());
  assert.equal(a, 'Invitation_Antonio_Mutimulo_Mozambique.docx');
  assert.equal(invitationFileName('Archbishop Antonio Mutimulo', 'Mozambique', taken), 'Invitation_Antonio_Mutimulo_Mozambique_2.docx');
  assert.equal(invitationFileName('Bishop Zoë', "Côte d'Ivoire", new Set()), 'Invitation_Zoe_Cote_D_Ivoire.docx');
  assert.equal(invitationFileName('Bishop Violet Clement Job', 'india', new Set()), 'Invitation_Violet_Clement_Job_India.docx');
  assert.equal(invitationFileName('Bishop John Smith', 'united kingdom', new Set()), 'Invitation_John_Smith_United_Kingdom.docx');
});

test('uploads: recipient name is read from an invitation letter too', () => {
  assert.equal(readRecipientName(invXml), 'ARCHBISHOP ANTONIO MUTIMULO');
});

test('invitation (second version of the letter): country-only address line', () => {
  const x2 = readFileSync(new URL('./fixtures/invitation-document-2.xml', import.meta.url), 'utf8');
  const d = detectInvitation(x2);
  assert.equal(d.nameText, 'BISHOP VIOLET CLEMENT JOB,');
  assert.deepEqual(d.addressText, ['C/O REPENTANCE & HOLINESS,', 'INDIA.']);
  const out = applyInvitation(x2, invitationFields({ fullName: 'Archbishop Antonio Mutimulo', country: 'Mozambique' }));
  assert.deepEqual(detectInvitation(out), { nameText: 'ARCHBISHOP ANTONIO MUTIMULO,', addressText: ['C/O REPENTANCE & HOLINESS,', 'MOZAMBIQUE.'], regionText: '' });
  assert.equal(readRecipientName(x2), 'BISHOP VIOLET CLEMENT JOB');
});

// ---------------- Reservation letters ----------------
const resXml = readFileSync(new URL('./fixtures/reservation-document.xml', import.meta.url), 'utf8');

test('reservation: the name after "NAME:" is found', () => {
  assert.deepEqual(detectReservation(resXml), { nameText: 'JULIER BRUCHWITZ', addressText: [], regionText: '' });
  assert.equal(readRecipientName(resXml), 'JULIER BRUCHWITZ', 'uploads of finished reservation letters show the name');
});

test('reservation: only the name changes; label, formatting and every other word are byte-identical', () => {
  const out = applyReservation(resXml, reservationFields({ fullName: 'Senior Archbishop Julia Bruchwitz' }));
  assert.equal(detectReservation(out).nameText, 'SENIOR ARCHBISHOP JULIA BRUCHWITZ');
  const nameAt = resXml.lastIndexOf('<w:t', resXml.indexOf('JULIER'));
  assert.equal(out.slice(0, nameAt), resXml.slice(0, nameAt), 'logo, date and the "NAME:" label are untouched');
  const tail = 'Thank you for making your reservation';
  assert.equal(out.slice(out.indexOf(tail)), resXml.slice(resXml.indexOf(tail)), 'dates, rate, room, confirmation number and policy untouched');
  assert.ok(!/JULIER|BRUCHWITZ(?! )/.test(out.slice(0, out.indexOf(tail)).replace('JULIA BRUCHWITZ', '')), 'old name fully removed');
  const nameRun = out.slice(out.lastIndexOf('<w:r', out.indexOf('SENIOR ARCHBISHOP')), out.indexOf('</w:r>', out.indexOf('SENIOR ARCHBISHOP')));
  assert.ok(!nameRun.includes('<w:b/>'), 'the name keeps the template formatting (not forced bold)');
  const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
  assert.equal(count(out, /<w:p[ >]/g) - count(out, /<\/w:p>/g), count(resXml, /<w:p[ >]/g) - count(resXml, /<\/w:p>/g));
});

test('reservation: escaping, fields and validation', () => {
  assert.ok(applyReservation(resXml, { nameLine: 'A & B' }).includes('A &amp; B'));
  assert.equal(reservationFields({ fullName: ' pastor daniel stückrath, ' }).nameLine, 'PASTOR DANIEL STÜCKRATH');
  const mk = (n: string, row: number): Recipient => ({ id: String(row), sourceRow: row, fullName: n, poBox: '', town: '', residenceRegion: '', appointedRegions: [], issues: [] });
  const list = [mk('Pastor Daniel Stückrath', 2), mk('Anita Lutz', 3), mk('pastor  daniel stückrath', 4), mk('', 5)];
  validateNames(list);
  assert.deepEqual(list.map((r) => r.issues.map((i) => i.code)), [[], [], ['duplicate'], ['missing_name']]);
});

test('reservation: file names', () => {
  const taken = new Set<string>();
  const a = reservationFileName('Pastor Daniel Stückrath', taken);
  taken.add(a.toLowerCase());
  assert.equal(a, 'Reservation_Daniel_Stuckrath.docx');
  assert.equal(reservationFileName('Daniel Stückrath', taken), 'Reservation_Daniel_Stuckrath_2.docx');
});
