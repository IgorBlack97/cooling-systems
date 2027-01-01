import { expect, test } from "vitest";
import { carrierName, formatTtn, purchaseTrackingUrl, trackingUrl } from "./carrier";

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

test.each([
  ["20 4500 0000 0000", "https://novaposhta.ua/tracking/20450000000000"],
  ["0500000000000", "https://track.ukrposhta.ua/tracking_UA.html?barcode=0500000000000"],
  ["200000000000", "https://meestposhta.com.ua/parcel-track?parcel_number=200000000000"],
  ["TEST-0001", null],
])("leads %j to the page of its carrier", (ttn, url) => {
  expect(trackingUrl(ttn)).toBe(url);
});

test.each([
  ["20 4500 0000 0000", "https://novaposhta.ua/tracking/20450000000000"],
  ["LP00 1234 5678 9012", "https://t.17track.net/en#nums=LP00123456789012"],
  ["самовивіз", null],
  ["TEST", null],
])("leads the purchase %j to a page that knows it", (number, url) => {
  expect(purchaseTrackingUrl(number)).toBe(url);
});
