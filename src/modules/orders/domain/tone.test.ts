import { expect, test } from "vitest";
import type { OrderState } from "./rules";
import { orderTone } from "./tone";

const paidAt = new Date();
const base: OrderState = { status: "accepted", paidAt: null, deletedAt: null };

test.each<[string, Partial<OrderState>, string | null]>([
  ["accepted", {}, "waiting"],
  ["shipped", { status: "shipped" }, "shipped"],
  ["shipped and paid", { status: "shipped", paidAt }, "shipped"],
  ["done", { status: "done" }, "done"],
  ["done and paid", { status: "done", paidAt }, "paid"],
  ["cancelled", { status: "cancelled", paidAt }, "cancelled"],
  ["deleted", { status: "done", deletedAt: new Date() }, null],
])("the colour of an order %s", (_, state, tone) => {
  expect(orderTone({ ...base, ...state })).toBe(tone);
});
