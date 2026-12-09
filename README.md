# Bishop Appointment Letter Generator

Upload your official Word letter once, upload a spreadsheet of Bishops, review, click
**GENERATE APPOINTMENT LETTERS**, and download individually personalised `.docx` letters
(or one ZIP). TypeScript end to end: Express backend, React + Tailwind frontend.

## Run it in VS Code

1. Install **Node.js 20 or newer** (nodejs.org). For *Preview* also install **LibreOffice** (libreoffice.org).
2. `File → Open Folder…` and choose this folder, then open the terminal (`Ctrl+\``).
3. ```bash
   npm install
   npm run dev
   ```
4. Open **http://localhost:5173**. The API runs on port 3001.

Other commands: `npm test` (unit tests) · `npm run build && npm start` (single server on :3001).

## Look and feel

Navy (`#000080`) and white, taken from the supplied flag. The colours are defined once at the top of `client/src/index.css`; the dove logo is
`client/public/logo.png` (replace that file to change it; it is also the browser-tab icon).

## Three letter types

Use the **Appointments / Invitations / Reservations** switch at the top of the left menu. Each type has its own template, records,
generated letters and uploads, so they never mix (appointments are stored in `server/data`, invitations in `server/data/invitation`, reservations in `server/data/reservation`).

**Invitations:** the spreadsheet has just two columns, **Full Name** and **Country**. In the invitation letter only two lines change:
the guest's name (`BISHOP VIOLET CLEMENT JOB,`) and the country line (`INDIA.`), both uppercase and bold as in your letter.
The `C/O REPENTANCE & HOLINESS,` line, the date and every word of the letter stay exactly as they are. A guest with no country, no name,
or the same name and country twice is flagged and held back. Files are named `Invitation_Violet_Clement_Job_India.docx`.

**Reservations (hotel reservation letter):** the spreadsheet has one column, **Full Name** (or Name / Names; a sheet with a single column of any heading also works).
Only the name after the bold `NAME:` label changes, in the template's own formatting and in capitals as in your sample. The date, arrival and departure dates,
rate, room type, confirmation number and cancellation policy are copied exactly, so they are the same on every letter. Files are named `Reservation_Daniel_Stuckrath.docx`.

## How it changes the letter

Only `word/document.xml` is edited, as text, in exactly three places. The letterhead, logos, header/footer,
fonts, spacing, numbering, signatures and every word of the letter are copied byte-for-byte.
The places are found by **structure**, not by sample names, so your template may contain any sample Bishop:

| Place in the letter | Found by | Replaced with |
|---|---|---|
| Name line (`BISHOP PAUL OGAM,`) | first of the 3 address lines above "Praise THE LORD JESUS," | name, UPPERCASE, bold (the trailing comma is kept) |
| `P.O BOX.` / `KAPCHEROP` | the other 2 address lines | `P.O. BOX 125` and/or town, UPPERCASE, bold |
| `Kodete Region` | text between "in charge of" and "under the following terms" | `KABARNET REGION`, bold. Several: `A REGION, B REGION and C REGION` (only the regions are bold) |

If a template doesn't match this shape, Step 1 tells you exactly what it couldn't find.
Uppercase is applied to the actual text (not Word's "All Caps"), and bold is set on the text itself.

## Rules built in

- **Regions:** `Main Altar` → `Region`, uppercase, geographic name untouched. Several regions in one cell are separated by `;`, `|` or a new line (never commas). Regions are never guessed.
- **Address:** P.O. Box if given (`125` or `P.O. Box 125` both work) → town column → your region-of-residence→town mapping (Step 3 settings) → otherwise the record is **flagged**. `N/A`, `none`, `-` etc. are treated as empty. Nothing is invented and no placeholder text is printed.
- **Titles:** the name is printed exactly as in the *Full Name* column (so include `Rt. Rev.` there if you want it). Titles are dropped only from the *file name*: `Bishop_John_Kipkorir_Appointment_Letter.docx`; duplicates become `_2`, `_3`.
- **Validation:** missing name / regions / address and exact duplicates (same name + same regions) **block** generation for that record; same name with different regions and a missing town are **warnings**.
- **Upload existing letters:** in the Print section, drop in finished letters (`.docx` and/or `.pdf`, as many as you like). Word files are converted to PDF; every file joins the same select / preview / merge / print / mark-as-printed flow as the generated letters. Exact duplicates are skipped, and the name is read from the letter (or the file name for PDFs).
- **Search:** the box at the top of every screen filters Review, Preview, Print and Downloads to the Bishops matching what you type (name, P.O. Box, town or region). Press Search or Enter; Clear shows everyone again.
- **Word + PDF:** every letter is made as a Word file (to edit) and a PDF copy (to print or send). PDFs are made with LibreOffice, so they can differ slightly from how Word draws the page. Edit the Word file when needed and use Word's *Save as PDF* for a final PDF. If LibreOffice isn't installed the Word letters are still made and the PDFs are skipped.
- **Printing (Dashboard):** tick up to 50 letters, *Preview selected* shows them as one merged PDF, then *Print* sends the whole batch in one print job. *Next 10 (or 5/20/25/50) not printed* + *Mark as printed* walk you through hundreds of letters in batches. Only up-to-date letters that have a PDF can be printed.
- **PDF layout:** LibreOffice draws two parts of this letterhead differently from Word (it wrapped "OFFICE OF THE SENIOR ARCHBISHOP" and drew the rainbow bar through it). `forLibreOffice()` in `letterXml.ts` fixes both in the copy used for the PDF only; the Word file is never changed.
- **No accidental duplicates:** unchanged letters are skipped on re-run. If a record or the template changes afterwards, its letter shows **Outdated** and is left out of the ZIP until regenerated.

## Layout

```
server/src/core   pure logic: letterXml (the editor), regions, address, validate, importer, fileName
server/src        docxFile (PizZip), soffice (preview), store (JSON + files in server/data), routes
server/test       unit tests + your real template as a fixture
client/src        React app: one file per step in steps/
```

Data lives in `server/data` (git-ignored): it survives restarts. Importing a new spreadsheet replaces the current project.
Uploaded files contain personal data; run this on a trusted machine (there is no login).
