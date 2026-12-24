import { randomBytes } from "node:crypto";

let lastMs = -1;
let lastSeq = 0;

/** UUIDv7 (RFC 9562), strictly increasing within the process: same millisecond bumps a 12-bit counter. */
export function uuidv7(): string {
  let ms = Date.now();
  if (ms <= lastMs) {
    // same ms (or clock stepped back): keep time monotonic and bump the counter
    ms = lastMs;
    lastSeq += 1;
    if (lastSeq > 0xfff) {
      ms += 1;
      lastSeq = 0;
    }
  } else {
    lastSeq = randomBytes(2).readUInt16BE() & 0x1ff; // leave headroom for the counter
  }
  lastMs = ms;

  const bytes = randomBytes(16);
  bytes.writeUIntBE(ms, 0, 6);
  bytes[6] = 0x70 | (lastSeq >> 8);
  bytes[7] = lastSeq & 0xff;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
