// A guess from the look of the number alone; no carrier is asked. Anything else stays unnamed.
const CARRIERS = [
  {
    format: /^\d{14}$/,
    name: "Нова пошта",
    page: "https://novaposhta.ua/tracking/",
  },
  {
    // Inside Ukraine 13 digits, abroad the international form such as RA123456789UA.
    format: /^(\d{13}|[A-Z]{2}\d{9}UA)$/i,
    name: "Укрпошта",
    page: "https://track.ukrposhta.ua/tracking_UA.html?barcode=",
  },
  {
    format: /^\d{12}$/,
    name: "Міст",
    page: "https://meestposhta.com.ua/parcel-track?parcel_number=",
  },
];

const compact = (ttn: string) => ttn.replace(/\s/g, "");
const carrierOf = (ttn: string) => CARRIERS.find(({ format }) => format.test(compact(ttn)));

export function carrierName(ttn: string): string | null {
  return carrierOf(ttn)?.name ?? null;
}

// The carrier's own page with the history of the parcel.
export function trackingUrl(ttn: string): string | null {
  const carrier = carrierOf(ttn);
  return carrier ? carrier.page + compact(ttn) : null;
}

// For reading only: digits in fours counted from the end. Other numbers are shown as they were typed.
export function formatTtn(ttn: string): string {
  const number = compact(ttn);
  return /^\d+$/.test(number) ? number.replace(/\B(?=(\d{4})+$)/g, " ") : ttn;
}
