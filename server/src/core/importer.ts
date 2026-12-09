import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { cleanCell, cleanPoBox } from './address.js';
import { ImportError } from './errors.js';
import { splitRegions } from './regions.js';
import type { Recipient } from './types.js';

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, '');
const HEADERS = {
  fullName: ['fullname', 'name', 'bishopname', 'nameofbishop'],
  poBox: ['pobox', 'postaladdress', 'poboxnumber'],
  town: ['town', 'postaltown'],
  residenceRegion: ['regionofresidence', 'residenceregion'],
  appointedRegions: ['appointedregions', 'appointedregion'],
} as const;
type Field = keyof typeof HEADERS;

function cellText(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return o.richText.map((t) => String((t as { text?: unknown }).text ?? '')).join('');
    if ('result' in o) return cellText(o.result);
    if ('text' in o) return cellText(o.text);
    return '';
  }
  return String(v);
}

async function readTable(buf: Buffer, fileName: string): Promise<string[][]> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv')) {
    const parsed = Papa.parse<string[]>(buf.toString('utf8').replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' });
    return parsed.data.map((row) => row.map(cellText));
  }
  if (lower.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    } catch {
      throw new ImportError('That file could not be read as an .xlsx workbook.');
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new ImportError('The workbook has no sheets.');
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) cells.push(cellText(row.getCell(c).value));
      rows.push(cells);
    });
    return rows;
  }
  throw new ImportError('Please upload an .xlsx or .csv file.');
}

export async function parseRecipients(buf: Buffer, fileName: string): Promise<Recipient[]> {
  const table = await readTable(buf, fileName);
  if (table.length < 2) throw new ImportError('The file has no data rows.');

  const header = table[0].map(norm);
  const col = {} as Record<Field, number>;
  for (const f of Object.keys(HEADERS) as Field[]) col[f] = header.findIndex((h) => (HEADERS[f] as readonly string[]).includes(h));
  const missing = (['fullName', 'appointedRegions'] as Field[]).filter((f) => col[f] < 0);
  if (missing.length)
    throw new ImportError(
      `Missing required column(s): ${missing.map((f) => (f === 'fullName' ? 'Full Name' : 'Appointed Region(s)')).join(', ')}. ` +
        'Download the sample spreadsheet to see the expected columns.',
    );

  const get = (row: string[], f: Field) => (col[f] >= 0 ? row[col[f]] ?? '' : '');
  const out: Recipient[] = [];
  table.slice(1).forEach((row, i) => {
    if (row.every((c) => !String(c).trim())) return;
    out.push({
      id: randomUUID(),
      sourceRow: i + 2,
      fullName: cleanCell(get(row, 'fullName')),
      poBox: cleanPoBox(get(row, 'poBox')),
      town: cleanCell(get(row, 'town')),
      residenceRegion: cleanCell(get(row, 'residenceRegion')),
      appointedRegions: splitRegions(String(get(row, 'appointedRegions'))),
      issues: [],
    });
  });
  if (!out.length) throw new ImportError('The file has no data rows.');
  return out;
}

export async function sampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Bishops');
  ws.columns = [
    { header: 'Full Name', key: 'n', width: 32 },
    { header: 'P.O. Box', key: 'p', width: 14 },
    { header: 'Town', key: 't', width: 18 },
    { header: 'Region of Residence', key: 'r', width: 26 },
    { header: 'Appointed Region(s)', key: 'a', width: 52 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.addRows([
    { n: 'Rt. Rev. John Kipkorir', p: '125', t: 'Kabarnet', r: 'Kabarnet Main Altar', a: 'Kabarnet Main Altar' },
    { n: 'Bishop Peter Cheruiyot', p: '', t: 'Nakuru', r: 'Nakuru Main Altar', a: 'Nakuru Main Altar; Kericho Main Altar' },
    { n: 'Bishop Daniel Kiptoo', p: '88', t: 'Eldoret', r: 'Eldoret Main Altar', a: 'Eldoret Main Altar; Kitale Main Altar; Kericho Main Altar' },
  ]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const INVITE_HEADERS = {
  fullName: HEADERS.fullName,
  country: ['country', 'nation', 'countryname', 'countryofresidence'],
} as const;

/** Invitation spreadsheet: just two columns, Full Name and Country. Any other column is ignored. */
export async function parseInvitees(buf: Buffer, fileName: string): Promise<Recipient[]> {
  const table = await readTable(buf, fileName);
  if (table.length < 2) throw new ImportError('The file has no data rows.');
  const header = table[0].map(norm);
  const find = (names: readonly string[]) => header.findIndex((h) => names.includes(h));
  const col = { fullName: find(INVITE_HEADERS.fullName), country: find(INVITE_HEADERS.country) };
  const missing = [col.fullName < 0 ? 'Full Name' : '', col.country < 0 ? 'Country' : ''].filter(Boolean);
  if (missing.length)
    throw new ImportError(`Missing required column(s): ${missing.join(', ')}. Download the sample spreadsheet to see the expected columns.`);

  const out: Recipient[] = [];
  table.slice(1).forEach((row, i) => {
    if (row.every((c) => !String(c).trim())) return;
    out.push({
      id: randomUUID(),
      sourceRow: i + 2,
      fullName: cleanCell(row[col.fullName] ?? ''),
      poBox: '',
      town: '',
      residenceRegion: '',
      appointedRegions: [],
      country: cleanCell(row[col.country] ?? ''),
      city: '',
      issues: [],
    });
  });
  if (!out.length) throw new ImportError('The file has no data rows.');
  return out;
}

export async function inviteeSampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Guests');
  ws.columns = [
    { header: 'Full Name', key: 'n', width: 36 },
    { header: 'Country', key: 'k', width: 24 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.addRows([
    { n: 'Archbishop Antonio Mutimulo', k: 'Mozambique' },
    { n: 'Bishop Violet Clement Job', k: 'India' },
    { n: 'Rt. Rev. Grace Mwangi', k: 'Uganda' },
  ]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const NAME_HEADERS = [...HEADERS.fullName, 'names', 'guest', 'guestname', 'guestnames', 'nameofguest', 'participant', 'participants', 'participantname'];

/** Names-only spreadsheet. Uses the column headed Name / Full Name / Names; if the sheet has a single column, that column. */
export async function parseNames(buf: Buffer, fileName: string): Promise<Recipient[]> {
  const table = await readTable(buf, fileName);
  if (table.length < 2) throw new ImportError('The file has no data rows.');
  const header = table[0].map(norm);
  let col = header.findIndex((h) => NAME_HEADERS.includes(h));
  if (col < 0 && table[0].filter((c) => String(c).trim()).length === 1) col = table[0].findIndex((c) => String(c).trim());
  if (col < 0) throw new ImportError('Could not find a column of names. Put the names in a column headed "Full Name" (or "Name"). Download the sample spreadsheet to see the layout.');
  const out: Recipient[] = [];
  table.slice(1).forEach((row, i) => {
    if (!String(row[col] ?? '').trim()) return;
    out.push({ id: randomUUID(), sourceRow: i + 2, fullName: cleanCell(row[col] ?? ''), poBox: '', town: '', residenceRegion: '', appointedRegions: [], issues: [] });
  });
  if (!out.length) throw new ImportError('The file has no names.');
  return out;
}

export async function namesSampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Guests');
  ws.columns = [{ header: 'Full Name', key: 'n', width: 40 }];
  ws.getRow(1).font = { bold: true };
  ws.addRows([{ n: 'Senior Archbishop Julia Bruchwitz' }, { n: 'Pastor Viola Dubberstein' }, { n: 'Bishop Grace Kliem' }]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
