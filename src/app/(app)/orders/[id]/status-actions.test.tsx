import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ setPaymentAction: vi.fn(), setDeliveryAction: vi.fn(), setLossAction: vi.fn() }));

import { LossForm, StatusActions, type StatusActionsProps } from "./status-actions";

const base: StatusActionsProps = { orderId: "o1", payment: "unpaid", delivery: "not_shipped", trackingNumber: null, payoutGiven: false };
const html = (over: Partial<StatusActionsProps> = {}) => renderToStaticMarkup(<StatusActions {...base} {...over} />);

describe("StatusActions", () => {
  it("not shipped and unpaid: mark paid, mark shipped with an optional tracking number, mark received", () => {
    const out = html();
    expect(out).toContain("Відмітити оплачено");
    expect(out).toContain("Відмітити відправлено");
    expect(out).toContain("Відмітити отримано");
    expect(out).toContain('name="trackingNumber"');
    expect(out).not.toContain("Зняти оплату");
    expect(out).not.toContain("Зняти відправлено");
  });

  it("AC-20: the tracking number field keeps the saved value", () => {
    expect(html({ trackingNumber: "2045" })).toContain('value="2045"');
  });

  it("shipped and paid: the marks can be taken off, and receiving is offered", () => {
    const out = html({ payment: "paid", delivery: "shipped" });
    expect(out).toContain("Зняти оплату");
    expect(out).toContain("Зняти відправлено");
    expect(out).toContain("Відмітити отримано");
    expect(out).not.toContain("Відмітити оплачено");
    expect(out).not.toContain("Відмітити відправлено");
  });

  it("AC-56: received still offers the take-off buttons so the refusal is explained, never silently hidden", () => {
    const out = html({ payment: "paid", delivery: "received" });
    expect(out).toContain("Зняти оплату");
    expect(out).toContain("Зняти відправлено");
    expect(out).not.toContain("Відмітити отримано");
  });

  it("AC-54: unmarking paid when the payout is already given goes through the confirmation step", () => {
    const out = html({ payment: "paid", payoutGiven: true });
    expect(out).toContain('href="?confirm=unpay"');
    expect(out).toContain("Зняти оплату");
  });
});

describe("LossForm", () => {
  it("AC-33: a money field with the saved loss and a save button", () => {
    const out = renderToStaticMarkup(<LossForm orderId="o1" lossText="150,00" />);
    expect(out).toContain("Збиток");
    expect(out).toContain('value="150,00"');
    expect(out).toContain("Зберегти збиток");
  });
});
