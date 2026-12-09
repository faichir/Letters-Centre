import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LetterKind } from './core/engines.js';
import type { Detection } from './core/letterXml.js';
import { DEFAULT_SETTINGS, type LetterRecord, type Recipient, type Settings, type UploadedLetter } from './core/types.js';

export const DATA_DIR = process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data');

export interface State {
  templateName: string | null;
  templateHash: string;
  detection: Detection | null;
  recipients: Recipient[];
  letters: Record<string, LetterRecord>;
  uploads: UploadedLetter[];
  settings: Settings;
}

const blank = (): State => ({
  templateName: null,
  templateHash: '',
  detection: null,
  recipients: [],
  letters: {},
  uploads: [],
  settings: structuredClone(DEFAULT_SETTINGS),
});

/**
 * One store per letter type, each with its own template, records, letters and uploads.
 * Appointment letters keep the original folder (server/data) so existing work is not moved;
 * invitations live in server/data/invitation.
 */
export function createStore(kind: LetterKind) {
  const dir = kind === 'appointment' ? DATA_DIR : path.join(DATA_DIR, kind);
  const LETTERS_DIR = path.join(dir, 'letters');
  const UPLOADS_DIR = path.join(dir, 'uploads');
  const STATE_FILE = path.join(dir, 'state.json');
  const TEMPLATE_FILE = path.join(dir, 'template.docx');
  fs.mkdirSync(LETTERS_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  function load(): State {
    try {
      return { ...blank(), ...(JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<State>) };
    } catch {
      return blank();
    }
  }

  /** Kept in memory and mirrored to state.json so a restart doesn't lose the project. */
  const state: State = load();
  const save = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state));

  const letterPath = (id: string) => path.join(LETTERS_DIR, `${id}.docx`);
  const pdfPath = (id: string) => path.join(LETTERS_DIR, `${id}.pdf`);
  const readTemplate = () => fs.readFileSync(TEMPLATE_FILE);
  const uploadWordPath = (id: string) => path.join(UPLOADS_DIR, `${id}.docx`);
  /** The printable PDF of an upload. For a .pdf upload this is the uploaded file itself. */
  const uploadPdfPath = (id: string) => path.join(UPLOADS_DIR, `${id}.pdf`);

  function setTemplate(buf: Buffer, name: string, detection: Detection) {
    fs.writeFileSync(TEMPLATE_FILE, buf);
    state.templateName = name;
    state.templateHash = createHash('sha1').update(buf).digest('hex');
    state.detection = detection;
    save();
  }

  function removeLetter(id: string) {
    delete state.letters[id];
    fs.rmSync(letterPath(id), { force: true });
    fs.rmSync(pdfPath(id), { force: true });
  }

  function clearLetters() {
    state.letters = {};
    for (const f of fs.readdirSync(LETTERS_DIR)) fs.rmSync(path.join(LETTERS_DIR, f), { force: true });
  }

  function removeUpload(id: string) {
    state.uploads = state.uploads.filter((u) => u.id !== id);
    fs.rmSync(uploadWordPath(id), { force: true });
    fs.rmSync(uploadPdfPath(id), { force: true });
  }

  function clearUploads() {
    state.uploads = [];
    for (const f of fs.readdirSync(UPLOADS_DIR)) fs.rmSync(path.join(UPLOADS_DIR, f), { force: true });
  }

  return { kind, state, save, letterPath, pdfPath, readTemplate, setTemplate, removeLetter, clearLetters, uploadWordPath, uploadPdfPath, removeUpload, clearUploads };
}
export type Store = ReturnType<typeof createStore>;
