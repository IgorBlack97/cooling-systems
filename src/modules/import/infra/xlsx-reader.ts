import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { AppError } from "../../../shared/errors";

/**
 * A small read-only .xlsx reader for the one-time import: a zip container (stored or deflate entries),
 * shared strings, sheet cells and solid fill colours. It uses only Node's built-in zlib, so the import
 * adds no dependency. Formulas are not evaluated: the cached `<v>` value is read as written.
 */

export type Cell = { value: string | null; fill: string | null };

export class Sheet {
  constructor(private readonly rows: Map<number, Map<string, Cell>>) {}
  cell(column: string, row: number): Cell | undefined {
    return this.rows.get(row)?.get(column);
  }
  /** Highest row number that has any cell. */
  get lastRow(): number {
    return Math.max(0, ...this.rows.keys());
  }
}

export class Workbook {
  constructor(
    readonly sheetNames: string[],
    private readonly sheets: Map<string, Sheet>,
  ) {}
  sheet(name: string): Sheet | undefined {
    return this.sheets.get(name);
  }
}

const badFile = (detail: string) => new AppError("import.bad_file", `Файл не є коректною таблицею .xlsx: ${detail}`);

function unzip(buf: Buffer): Map<string, Buffer> {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw badFile("не знайдено zip-каталог");
  const count = buf.readUInt16LE(end + 10);
  let offset = buf.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) throw badFile("пошкоджений zip-каталог");
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString("utf8", offset + 46, offset + 46 + nameLength);
    const dataStart = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
    const data = buf.subarray(dataStart, dataStart + compressedSize);
    if (method === 0) files.set(name, data);
    else if (method === 8) files.set(name, inflateRawSync(data));
    else throw badFile(`непідтримуваний спосіб стиснення ${method}`);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e],
  );

function attributes(tag: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:]+)="([^"]*)"/g)) result[m[1]] = decode(m[2]);
  return result;
}

const text = (files: Map<string, Buffer>, name: string): string | undefined => files.get(name)?.toString("utf8");

function sharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((si) =>
    [...si[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decode(t[1])).join(""),
  );
}

/** Style index → solid fill colour (`FFRRGGBB`, `theme:N` or `indexed:N`), or null when the cell has no fill. */
function styleFills(xml: string | undefined): (string | null)[] {
  if (!xml) return [];
  const fillsXml = /<fills\b[^>]*>([\s\S]*?)<\/fills>/.exec(xml)?.[1] ?? "";
  const fills = [...fillsXml.matchAll(/<fill\b[^>]*>([\s\S]*?)<\/fill>/g)].map((f) => {
    if (!/patternType="solid"/.test(f[1])) return null;
    const fg = /<fgColor\b([^>]*)\/?>/.exec(f[1]);
    if (!fg) return null;
    const a = attributes(fg[1]);
    return a.rgb ?? (a.theme !== undefined ? `theme:${a.theme}` : a.indexed !== undefined ? `indexed:${a.indexed}` : null);
  });
  const xfsXml = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? "";
  return [...xfsXml.matchAll(/<xf\b([^>]*?)\/?>/g)].map((xf) => fills[Number(attributes(xf[1]).fillId ?? 0)] ?? null);
}

function parseSheet(xml: string, strings: string[], fills: (string | null)[]): Sheet {
  const rows = new Map<number, Map<string, Cell>>();
  for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const a = attributes(c[1]);
    const ref = /^([A-Z]+)(\d+)$/.exec(a.r ?? "");
    if (!ref) continue;
    const body = c[2] ?? "";
    let value: string | null = null;
    if (a.t === "inlineStr") {
      value = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decode(t[1])).join("");
    } else {
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      if (v !== undefined) value = a.t === "s" ? (strings[Number(v)] ?? null) : decode(v);
    }
    const cell: Cell = { value: value === "" ? null : value, fill: fills[Number(a.s ?? 0)] ?? null };
    const rowNumber = Number(ref[2]);
    const row = rows.get(rowNumber) ?? new Map<string, Cell>();
    row.set(ref[1], cell);
    rows.set(rowNumber, row);
  }
  return new Sheet(rows);
}

export function readWorkbook(path: string): Workbook {
  let files: Map<string, Buffer>;
  try {
    files = unzip(readFileSync(path));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw badFile(error instanceof Error ? error.message : "не вдалося прочитати файл");
  }
  const workbookXml = text(files, "xl/workbook.xml");
  const relsXml = text(files, "xl/_rels/workbook.xml.rels");
  if (!workbookXml || !relsXml) throw badFile("немає xl/workbook.xml");

  const targets = new Map<string, string>();
  for (const r of relsXml.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const a = attributes(r[1]);
    if (a.Id && a.Target) targets.set(a.Id, a.Target);
  }
  const strings = sharedStrings(text(files, "xl/sharedStrings.xml"));
  const fills = styleFills(text(files, "xl/styles.xml"));

  const names: string[] = [];
  const sheets = new Map<string, Sheet>();
  for (const s of workbookXml.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const a = attributes(s[1]);
    const target = targets.get(a["r:id"] ?? "");
    if (!a.name || !target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const xml = text(files, path);
    if (!xml) throw badFile(`немає аркуша ${a.name}`);
    names.push(a.name);
    sheets.set(a.name, parseSheet(xml, strings, fills));
  }
  return new Workbook(names, sheets);
}
