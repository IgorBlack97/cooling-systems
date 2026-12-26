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

// For reading only: digits in fours counted from the end. Other numbers are shown as they were typed.
export function formatTtn(ttn: string): string {
  const number = ttn.replace(/\s/g, "");
  return /^\d+$/.test(number) ? number.replace(/\B(?=(\d{4})+$)/g, " ") : ttn;
}
