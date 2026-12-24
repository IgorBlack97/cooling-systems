import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ cancelOrderAction: vi.fn() }));

import { CancelPanel } from "./cancel-panel";

const NBSP = "\u00a0";
const html = (over: { givenKop?: number } = {}) =>
  renderToStaticMarkup(<CancelPanel orderId="o1" orderNumber={107} {...over} />).replaceAll(NBSP, " ");

describe("CancelPanel", () => {
  it("W-07b: states the consequences and offers «Так, скасувати» and «Не скасовувати» on the same screen", () => {
    const out = html();
    expect(out).toContain("Скасувати замовлення #107?");
    expect(out).toContain("компоненти повернуться в ті самі партії");
    expect(out).toContain("прибуток і виплата стануть 0");
    expect(out).toContain("Так, скасувати");
    expect(out).toContain("Не скасовувати");
    expect(out).toContain('href="/orders/o1"');
  });

  it("without a given payout it does not talk about the balance", () => {
    expect(html()).not.toContain("віддана");
  });

  it("AC-32: a payout already given stays as a separate line of the balance, and the amount is named", () => {
    const out = html({ givenKop: 68100 });
    expect(out).toContain("681,00 ₴");
    expect(out).toContain("лишиться окремим рядком у балансі");
  });
});
