// A guess from the look of the number alone; no carrier is asked. Anything else stays unnamed.
const FORMATS: [RegExp, string][] = [
  [/^\d{14}$/, "Нова пошта"],
  // Inside Ukraine 13 digits, abroad the international form such as RA123456789UA.
  [/^(\d{13}|[A-Z]{2}\d{9}UA)$/i, "Укрпошта"],
  [/^\d{12}$/, "Міст"],
];

export function carrierName(ttn: string): string | null {
  const number = ttn.replace(/\s/g, "");
  return FORMATS.find(([format]) => format.test(number))?.[1] ?? null;
}
