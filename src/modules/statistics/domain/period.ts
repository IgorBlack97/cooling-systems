// Orders before this year came from the spreadsheet without real dates, so they have yearly totals only.
export const FIRST_MONTHLY_YEAR = 2027;

// The owner's calendar, whatever the time zone of the server is.
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Kyiv",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// "2027-01-31": days compare as text, and a year or a month is the start of one.
export function dayOf(date: Date): string {
  const parts = Object.fromEntries(calendar.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export const yearOf = (day: string) => Number(day.slice(0, 4));

export type Period = (day: string) => boolean;

export const inYear =
  (year: number): Period =>
  (day) =>
    day.startsWith(`${year}-`);

export const inMonth = (year: number, month: number): Period => {
  const start = `${year}-${String(month).padStart(2, "0")}-`;
  return (day) => day.startsWith(start);
};

// The part of `year` up to the same day as `today`, to compare with a year that still goes on.
export const inYearUntil =
  (year: number, today: string): Period =>
  (day) =>
    inYear(year)(day) && day.slice(5) <= today.slice(5);

// How many months of the year have begun.
export function monthsStarted(year: number, today: string): number {
  if (yearOf(today) > year) return 12;
  return yearOf(today) === year ? Number(today.slice(5, 7)) : 0;
}

// "all" is the comparison of the years; without a known year in the address the current one opens.
export function parseTab(
  value: string | string[] | undefined,
  years: readonly number[],
  currentYear: number,
): number | "all" {
  if (value === "all") return "all";
  return years.find((year) => String(year) === value) ?? currentYear;
}
