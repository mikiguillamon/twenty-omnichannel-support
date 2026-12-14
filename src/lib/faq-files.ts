import { unzipSync, strFromU8 } from 'fflate';
import Papa from 'papaparse';
import { SaxesParser } from 'saxes';

export type SheetRow = { number: number; cells: string[] };
export type FaqSheet = { name: string; rows: SheetRow[] };
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_ROWS = 1001,
  MAX_COLUMNS = 100;

function append(rows: SheetRow[], cells: string[], number: number) {
  if (!cells.some((cell) => cell.trim())) return;
  if (rows.length >= MAX_ROWS || cells.length > MAX_COLUMNS) throw Error('IMPORT_LIMIT');
  rows.push({ number, cells });
}

export function readDelimited(text: string, delimiter = ''): FaqSheet {
  if (text.length > MAX_FILE_BYTES) throw Error('IMPORT_LIMIT');
  const rows: SheetRow[] = [];
  const source = text.replace(/^\uFEFF/, '');
  const hint = source.match(/^sep=([,;\t|])\r?\n/i);
  let line = hint ? 2 : 1;
  Papa.parse<string[]>(source.slice(hint?.[0].length ?? 0), {
    delimiter: delimiter || hint?.[1] || '',
    delimitersToGuess: [',', ';', '\t', '|'],
    step(result, parser) {
      if (result.errors.some((e) => e.code !== 'UndetectableDelimiter')) {
        parser.abort();
        throw Error('INVALID_IMPORT_FILE');
      }
      append(rows, result.data, line++);
    },
  });
  return { name: '', rows };
}

// Parse OOXML as data only, including rich text runs. No DOM, formula
// evaluation, external relationships or unbounded worksheet dimensions.
function xml(
  bytes: Uint8Array,
  open: (name: string, attrs: Record<string, string>) => void,
  close?: (name: string) => void,
  text?: (value: string) => void,
) {
  if (!bytes) throw Error('INVALID_IMPORT_FILE');
  const parser = new SaxesParser();
  parser.on('doctype', () => {
    throw Error('INVALID_IMPORT_FILE');
  });
  const local = (name: string) => name.split(':').pop()!;
  parser.on('opentag', (tag) => open(local(tag.name), tag.attributes));
  if (close) parser.on('closetag', (tag) => close(local(tag.name)));
  if (text) {
    parser.on('text', text);
    parser.on('cdata', text);
  }
  parser.write(strFromU8(bytes)).close();
}

export function readXlsx(bytes: Uint8Array): FaqSheet[] {
  if (bytes.length > MAX_FILE_BYTES) throw Error('IMPORT_LIMIT');
  let budget = 16 * 1024 * 1024,
    parts = 0;
  const files = unzipSync(bytes, {
    filter(entry) {
      if (
        !/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w.-]+\.xml)$/.test(
          entry.name,
        )
      )
        return false;
      budget -= entry.originalSize;
      if (budget < 0 || ++parts > 35) throw Error('IMPORT_LIMIT');
      return true;
    },
  });
  const shared: string[] = [],
    paths = new Map<string, string>(),
    sheets: { name: string; path: string }[] = [];
  let value = '',
    reading = false;
  if (files['xl/sharedStrings.xml'])
    xml(
      files['xl/sharedStrings.xml'],
      (name) => {
        if (name === 'si') value = '';
        if (name === 't') reading = true;
      },
      (name) => {
        if (name === 't') reading = false;
        if (name === 'si') shared.push(value);
      },
      (chunk) => {
        if (reading) value += chunk;
      },
    );
  xml(files['xl/_rels/workbook.xml.rels'], (name, attrs) => {
    if (name === 'Relationship' && attrs.TargetMode !== 'External' && attrs.Target)
      paths.set(attrs.Id, attrs.Target.startsWith('/') ? attrs.Target.slice(1) : 'xl/' + attrs.Target);
  });
  xml(files['xl/workbook.xml'], (name, attrs) => {
    const path = paths.get(attrs['r:id']);
    if (name === 'sheet' && path?.startsWith('xl/worksheets/') && files[path])
      sheets.push({ name: attrs.name, path });
  });
  if (!sheets.length) throw Error('INVALID_IMPORT_FILE');
  return sheets.map(({ name, path }) => {
    const rows: SheetRow[] = [];
    let cells: string[] = [],
      number = 0,
      col = 0,
      type = '',
      formula = false,
      inCell = false;
    xml(
      files[path],
      (tag, attrs) => {
        if (tag === 'row') {
          cells = [];
          number = Number(attrs.r) || number + 1;
        }
        if (tag === 'c') {
          inCell = true;
          type = attrs.t;
          value = '';
          formula = false;
          reading = false;
          const letters = attrs.r?.match(/^[A-Z]+/)?.[0];
          col = letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : cells.length;
        }
        if (inCell && tag === 'f') formula = true;
        if (inCell && (tag === 't' || tag === 'v')) reading = true;
      },
      (tag) => {
        if (tag === 'v' || tag === 't') reading = false;
        if (tag === 'c') {
          inCell = false;
          if (!value && !formula) return;
          if (col >= MAX_COLUMNS) throw Error('IMPORT_LIMIT');
          if (type === 'e' || (formula && !value)) throw Error('IMPORT_FORMULA');
          const cell = type === 's' ? shared[Number(value)] : value;
          if (typeof cell !== 'string') throw Error('INVALID_IMPORT_FILE');
          cells[col] = cell;
        }
        if (tag === 'row')
          append(
            rows,
            Array.from(cells, (c) => c ?? ''),
            number,
          );
      },
      (chunk) => {
        if (reading) value += chunk;
      },
    );
    return { name, rows };
  });
}

export async function readFaqFile(file: File): Promise<FaqSheet[]> {
  if (file.size > MAX_FILE_BYTES) throw Error('IMPORT_LIMIT');
  if (!/\.(xlsx|csv|tsv|txt)$/i.test(file.name)) throw Error('INVALID_IMPORT_FILE');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) return readXlsx(bytes);
  let text: string;
  try {
    text = new TextDecoder(bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8', { fatal: true }).decode(
      bytes,
    );
  } catch {
    // Older Spanish Excel exports use Windows-1252 without an encoding marker.
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  if (text.includes('\0')) throw Error('INVALID_IMPORT_FILE');
  return [readDelimited(text, /\.tsv$/i.test(file.name) ? '\t' : '')];
}
