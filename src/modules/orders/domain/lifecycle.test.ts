import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import {
  applyDelivery,
  applyPayment,
  assertCanCancel,
  assertCanEditComposition,
  assertCanEditFields,
  nextOrderNumber,
  type OrderState,
} from "./lifecycle";

const order = (over: Partial<OrderState> = {}): OrderState => ({
  origin: "system",
  paymentStatus: "unpaid",
  deliveryStatus: "not_shipped",
  cancelledAt: null,
  ...over,
});

const codeOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return (e as AppError).code;
  }
  throw new Error("expected an AppError");
};

describe("nextOrderNumber (AC-65)", () => {
  it("is the largest issued number plus one, so a cancelled 107 is never reused", () => {
    expect(nextOrderNumber(107)).toBe(108);
  });
  it("starts at 1 on an empty database", () => {
    expect(nextOrderNumber(0)).toBe(1);
  });
  it.each([-1, 1.5, Number.NaN])("rejects %s", (n) => {
    expect(codeOf(() => nextOrderNumber(n))).toBe("order.number_invalid");
  });
});

describe("applyDelivery", () => {
  it("ships without touching payment (AC-20)", () => {
    const next = applyDelivery(order(), "shipped");
    expect(next.deliveryStatus).toBe("shipped");
    expect(next.paymentStatus).toBe("unpaid");
  });

  it("goes shipped → received → needs no tracking number (AC-72)", () => {
    const received = applyDelivery(applyDelivery(order(), "shipped"), "received");
    expect(received.deliveryStatus).toBe("received");
  });

  it("refuses 'received' before shipping (AC-24)", () => {
    expect(codeOf(() => applyDelivery(order(), "received"))).toBe("order.not_shipped");
  });

  it("allows undoing a mistaken 'shipped' (AC-55)", () => {
    expect(applyDelivery(order({ deliveryStatus: "shipped" }), "not_shipped").deliveryStatus).toBe("not_shipped");
  });

  it("refuses to unmark a received order (AC-56)", () => {
    const received = order({ deliveryStatus: "received" });
    expect(codeOf(() => applyDelivery(received, "not_shipped"))).toBe("order.received_locked");
    expect(codeOf(() => applyDelivery(received, "shipped"))).toBe("order.received_locked");
  });

  it("setting the same status again changes nothing", () => {
    const shipped = order({ deliveryStatus: "shipped" });
    expect(applyDelivery(shipped, "shipped")).toEqual(shipped);
    const received = order({ deliveryStatus: "received" });
    expect(applyDelivery(received, "received")).toEqual(received);
  });

  it("imported orders can be shipped and received like new ones (AC-52)", () => {
    const shipped = applyDelivery(order({ origin: "imported" }), "shipped");
    expect(applyDelivery(shipped, "received").deliveryStatus).toBe("received");
  });

  it("does not mutate its input", () => {
    const input = order();
    applyDelivery(input, "shipped");
    expect(input.deliveryStatus).toBe("not_shipped");
  });

  it("refuses any change on a cancelled order", () => {
    expect(codeOf(() => applyDelivery(order({ cancelledAt: "2026-12-01T00:00:00.000Z" }), "shipped"))).toBe("order.cancelled");
  });
});

describe("applyPayment", () => {
  it("toggles unpaid ↔ paid", () => {
    const paid = applyPayment(order(), true);
    expect(paid.paymentStatus).toBe("paid");
    expect(applyPayment(paid, false).paymentStatus).toBe("unpaid");
  });

  it("can be paid after shipping (cash on delivery) without changing delivery (AC-20)", () => {
    const next = applyPayment(order({ deliveryStatus: "shipped" }), true);
    expect(next.deliveryStatus).toBe("shipped");
    expect(next.paymentStatus).toBe("paid");
  });

  it("refuses to unmark payment on a received order (AC-56)", () => {
    expect(codeOf(() => applyPayment(order({ deliveryStatus: "received", paymentStatus: "paid" }), false))).toBe(
      "order.received_locked",
    );
  });

  it("allows marking a received order as paid", () => {
    expect(applyPayment(order({ deliveryStatus: "received" }), true).paymentStatus).toBe("paid");
  });

  it("works on imported orders (AC-52)", () => {
    expect(applyPayment(order({ origin: "imported" }), true).paymentStatus).toBe("paid");
  });

  it("refuses any change on a cancelled order", () => {
    expect(codeOf(() => applyPayment(order({ cancelledAt: "x" }), true))).toBe("order.cancelled");
  });
});

describe("assertCanEditComposition", () => {
  it("is allowed before shipping", () => {
    expect(() => assertCanEditComposition(order())).not.toThrow();
  });

  it.each(["shipped", "received"] as const)("is blocked once %s, even if paid (AC-22)", (deliveryStatus) => {
    expect(codeOf(() => assertCanEditComposition(order({ deliveryStatus, paymentStatus: "paid" })))).toBe("order.shipped_locked");
  });

  it("is blocked for imported orders in any delivery state (AC-52)", () => {
    for (const deliveryStatus of ["not_shipped", "shipped", "received"] as const) {
      expect(codeOf(() => assertCanEditComposition(order({ origin: "imported", deliveryStatus })))).toBe("order.imported_locked");
    }
  });

  it("is blocked for a cancelled order", () => {
    expect(codeOf(() => assertCanEditComposition(order({ cancelledAt: "x" })))).toBe("order.cancelled");
  });

  it("is allowed again after an undone shipment (AC-55)", () => {
    const back = applyDelivery(order({ deliveryStatus: "shipped" }), "not_shipped");
    expect(() => assertCanEditComposition(back)).not.toThrow();
  });
});

describe("assertCanEditFields", () => {
  it("is allowed for a live order in any delivery state", () => {
    for (const deliveryStatus of ["not_shipped", "shipped", "received"] as const) {
      expect(() => assertCanEditFields(order({ deliveryStatus }))).not.toThrow();
    }
  });
  it("is blocked for a cancelled order", () => {
    expect(codeOf(() => assertCanEditFields(order({ cancelledAt: "x" })))).toBe("order.cancelled");
  });
});

describe("assertCanCancel", () => {
  it.each(["not_shipped", "shipped", "received"] as const)("is allowed when %s (AC-29)", (deliveryStatus) => {
    expect(() => assertCanCancel(order({ deliveryStatus }))).not.toThrow();
  });

  it("is blocked for imported orders (AC-52)", () => {
    expect(codeOf(() => assertCanCancel(order({ origin: "imported" })))).toBe("order.imported_locked");
  });

  it("is blocked when already cancelled", () => {
    expect(codeOf(() => assertCanCancel(order({ cancelledAt: "x" })))).toBe("order.cancelled");
  });

  it("explains why an imported order cannot be cancelled", () => {
    try {
      assertCanCancel(order({ origin: "imported" }));
    } catch (e) {
      expect((e as AppError).message).toContain("не прив'язані до партій");
    }
  });
});
