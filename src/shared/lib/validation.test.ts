import { expect, test } from "vitest";
import { z } from "zod";
import { decimalField, fieldErrorsFrom, integerField } from "./validation";

const schema = z.object({
  price: decimalField("price", { max: "100", scale: 2 }),
  count: integerField("count", { min: 1 }),
});

test("normalises valid input", () => {
  expect(schema.parse({ price: " 12,340 ", count: "3" })).toEqual({ price: "12.34", count: 3 });
});

test.each(["", "-1", "100.01", "abc"])("refuses the amount %j", (price) => {
  const result = schema.safeParse({ price, count: "1" });

  expect(fieldErrorsFrom(result.error!)).toEqual({ price: "price" });
});

test.each(["", "0", "1.5", "-2", "9999999999"])("refuses the count %j", (count) => {
  const result = schema.safeParse({ price: "1", count });

  expect(fieldErrorsFrom(result.error!)).toEqual({ count: "count" });
});

test("refuses decimals the column cannot hold instead of rounding them", () => {
  const result = schema.safeParse({ price: "12,345", count: "1" });

  expect(fieldErrorsFrom(result.error!)).toEqual({ price: "Не більше 2 знаків після коми" });
});
