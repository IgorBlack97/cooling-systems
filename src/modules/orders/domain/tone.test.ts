import { expect, test } from "vitest";
import type { OrderState } from "./rules";
import { orderTone } from "./tone";

const paidAt = new Date();
const base: OrderState = { status: "in_progress", paidAt: null, deletedAt: null };

test.each<[string, Partial<OrderState>, string | null]>([
  ["in progress", {}, "waiting"],
  ["in progress and paid in advance", { paidAt }, "waiting"],
  ["done", { status: "done" }, "done"],
  ["done and paid", { status: "done", paidAt }, "paid"],
  ["cancelled", { status: "cancelled", paidAt }, null],
  ["deleted", { status: "done", deletedAt: new Date() }, null],
])("the colour of an order %s", (_, state, tone) => {
  expect(orderTone({ ...base, ...state })).toBe(tone);
});
