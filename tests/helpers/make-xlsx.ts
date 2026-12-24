import { crc32, deflateRawSync } from "node:zlib";

export type TestCell = string | number | { v: string | number | null; fill?: string };
export type TestSheet = { name: string; cells: Record<string, TestCell> };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function colNumber(col: string): number {
  return [...col].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
}

function zip(files: Record<string, string>, deflate: boolean): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, "utf8");
    const body = deflate ? deflateRawSync(raw) : raw;
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, body);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(deflate ? 8 : 0, 10);
    entry.writeUInt32LE(crc32(raw), 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}

/** A minimal but valid .xlsx: shared strings, solid fills as styles, one sheet part per sheet. */
export function makeXlsx(sheets: TestSheet[], options: { deflate?: boolean } = {}): Buffer {
  const strings: string[] = [];
  const stringId = (s: string) => {
    let i = strings.indexOf(s);
    if (i < 0) i = strings.push(s) - 1;
    return i;
  };
  const fills: string[] = [];
  const styleOf = (fill: string | undefined) => {
    if (!fill) return 0;
    let i = fills.indexOf(fill);
    if (i < 0) i = fills.push(fill) - 1;
    return i + 1;
  };

  const sheetXml = sheets.map((sheet) => {
    const rows = new Map<number, { col: string; xml: string }[]>();
    for (const [ref, cell] of Object.entries(sheet.cells)) {
      const [, col, rowText] = /^([A-Z]+)(\d+)$/.exec(ref)!;
      const spec = typeof cell === "object" ? cell : { v: cell };
      const style = styleOf(spec.fill);
      const attrs = `r="${ref}"${style ? ` s="${style}"` : ""}`;
      let xml: string;
      if (spec.v === null) xml = `<c ${attrs}/>`;
      else if (typeof spec.v === "number") xml = `<c ${attrs}><v>${spec.v}</v></c>`;
      else xml = `<c ${attrs} t="s"><v>${stringId(spec.v)}</v></c>`;
      const list = rows.get(Number(rowText)) ?? [];
      list.push({ col, xml });
      rows.set(Number(rowText), list);
    }
    const body = [...rows.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([n, cells]) => `<row r="${n}">${cells.sort((a, b) => colNumber(a.col) - colNumber(b.col)).map((c) => c.xml).join("")}</row>`)
      .join("");
    return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
  });

  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>`,
    "xl/workbook.xml": `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
      .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("")}</Relationships>`,
    "xl/styles.xml": `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills
      .map((rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`)
      .join("")}</fills><cellXfs count="${fills.length + 1}"><xf fillId="0"/>${fills.map((_, i) => `<xf fillId="${i + 2}" applyFill="1"/>`).join("")}</cellXfs></styleSheet>`,
  };
  sheetXml.forEach((xml, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = xml;
  });
  files["xl/sharedStrings.xml"] = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings
    .map((s) => `<si><t>${esc(s)}</t></si>`)
    .join("")}</sst>`;
  return zip(files, options.deflate ?? true);
}
