import { expect, test } from "vitest";
import { carrierName, formatTtn } from "./carrier";

// Invented numbers.
test.each([
  ["20450000000000", "Нова пошта"],
  ["2045 0000 0000 00", "Нова пошта"],
  ["0500000000000", "Укрпошта"],
  ["RA123456789UA", "Укрпошта"],
  ["200000000000", "Міст"],
  ["000000000000", "Міст"],
])("names the carrier of %s", (ttn, carrier) => {
  expect(carrierName(ttn)).toBe(carrier);
});

test.each(["", "TEST-1", "12345", "204500000000000", "самовивіз"])("leaves %j unnamed", (ttn) => {
  expect(carrierName(ttn)).toBeNull();
});

test.each([
  ["20450000000000", "20 4500 0000 0000"],
  ["0500000000000", "0 5000 0000 0000"],
  ["200000000000", "2000 0000 0000"],
  ["2045 0000 000000", "20 4500 0000 0000"],
  ["RA123456789UA", "RA123456789UA"],
  ["TEST-0001", "TEST-0001"],
  ["два рази", "два рази"],
])("groups the digits of %j from the end", (ttn, shown) => {
  expect(formatTtn(ttn)).toBe(shown);
});
