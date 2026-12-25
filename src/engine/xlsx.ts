/**
 * Classeur Excel (.xlsx) d'un salon : mêmes colonnes que le CSV, mais avec de
 * vraies dates, un en-tête figé et un filtre.
 *
 * Un .xlsx est un zip de fichiers XML : conflux (déjà là pour le paquet) suffit,
 * sans bibliothèque de tableur. Les textes sont des chaînes « inline », jamais
 * des formules : un message qui commence par `=` reste du texte.
 */
import { Writer } from '@transcend-io/conflux';
import { messageCells, type ExportContext } from './exporters';
import type { RawMessage } from './types';

/** Limites d'Excel : au-delà, le fichier est refusé à l'ouverture. */
const MAX_CELL = 32_767;
export const MAX_ROWS_PER_SHEET = 1_048_575;

const HEADERS = ['ChannelID', 'Channel', 'ChannelType', 'AuthorID', 'Author', 'Date (UTC)', 'Edited', 'Content', 'Attachments', 'Reactions'];
const WIDTHS = [20, 18, 12, 20, 18, 19, 8, 80, 40, 20];
/** Index de la colonne de date, seule à ne pas être du texte. */
const DATE_COLUMN = 5;

const COLUMN = 'ABCDEFGHIJ';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';

/**
 * Texte sûr pour une cellule : caractères interdits par XML retirés, demi-paires
 * UTF-16 isolées remplacées, `_xHHHH_` neutralisé (Excel le décoderait), et
 * coupé à la taille maximale d'une cellule sans casser un emoji.
 */
export function cellText(value: string): string {
  let text = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
    .replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_');
  if (text.length > MAX_CELL) {
    text = text.slice(0, MAX_CELL - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
  }
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
}

const textCell = (ref: string, value: string, style = 0): string => (
  value === ''
    ? ''
    : `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${cellText(value)}</t></is></c>`
);

/** Jours depuis le 30/12/1899, la façon dont Excel range une date. */
function excelDate(iso: string): number | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms / 86_400_000 + 25_569;
}

function row(n: number, values: string[]): string {
  const cells = values.map((value, i) => {
    const ref = `${COLUMN[i]}${n}`;
    if (i === DATE_COLUMN) {
      const serial = excelDate(value);
      if (serial !== null) return `<c r="${ref}" s="2"><v>${serial}</v></c>`;
    }
    return textCell(ref, value, i === 7 ? 3 : 0);
  });
  return `<row r="${n}">${cells.join('')}</row>`;
}

function* sheetXml(ctx: ExportContext, messages: RawMessage[], from: number, to: number): Generator<string> {
  yield `${XML}<worksheet xmlns="${NS_MAIN}">`
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `<cols>${WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData><row r="1">${HEADERS.map((h, i) => textCell(`${COLUMN[i]}1`, h, 1)).join('')}</row>`;
  let chunk = '';
  for (let i = from; i < to; i += 1) {
    const message = messages[i];
    if (!message) continue;
    chunk += row(i - from + 2, messageCells(ctx, message));
    if (chunk.length > 64_000) {
      yield chunk;
      chunk = '';
    }
  }
  yield `${chunk}</sheetData><autoFilter ref="A1:J${to - from + 1}"/></worksheet>`;
}

const STYLES = `${XML}<styleSheet xmlns="${NS_MAIN}">`
  + '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="4">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
  + '</cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export async function toXlsx(
  ctx: ExportContext,
  messages: RawMessage[],
  rowsPerSheet = MAX_ROWS_PER_SHEET,
): Promise<Blob> {
  const sheets = Math.max(1, Math.ceil(messages.length / rowsPerSheet));
  const ids = Array.from({ length: sheets }, (_, i) => i + 1);

  const { readable, writable } = new Writer();
  const blob = new Response(readable, {
    headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  }).blob();
  const writer = writable.getWriter();
  const add = async (name: string, text: string): Promise<void> => {
    await writer.write({ name, stream: () => new Blob([text]).stream() });
  };

  await add('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + ids.map((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + '</Types>');
  await add('_rels/.rels', `${XML}<Relationships xmlns="${NS_PKG_REL}">`
    + `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  await add('xl/workbook.xml', `${XML}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><bookViews><workbookView/></bookViews><sheets>`
    + ids.map((n) => `<sheet name="Messages${n > 1 ? ` ${n}` : ''}" sheetId="${n}" r:id="rId${n}"/>`).join('')
    + '</sheets></workbook>');
  await add('xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS_PKG_REL}">`
    + ids.map((n) => `<Relationship Id="rId${n}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')
    + `<Relationship Id="rId${sheets + 1}" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`);
  await add('xl/styles.xml', STYLES);

  const encoder = new TextEncoder();
  for (const n of ids) {
    const from = (n - 1) * rowsPerSheet;
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (const text of sheetXml(ctx, messages, from, Math.min(messages.length, from + rowsPerSheet))) {
      parts.push(encoder.encode(text));
    }
    // Des blocs d'octets dans un Blob : jamais la feuille entière en une chaîne.
    const sheet = new Blob(parts);
    await writer.write({ name: `xl/worksheets/sheet${n}.xml`, stream: () => sheet.stream() });
  }
  await writer.close();
  return blob;
}
