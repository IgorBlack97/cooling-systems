import { divRoundHalfUp } from "../../../shared/money";

/** Payouts to the father start after this much net profit (100 UAH). */
export const PAYOUT_DEDUCTION_KOP = 10_000;

/** The payout is 0 because the profit does not cover the 100 UAH deduction (AC-26). */
export function isPayoutBelowThreshold(netProfitKop: number): boolean {
  return netProfitKop < PAYOUT_DEDUCTION_KOP;
}

export type OrderMoneyInput = {
  saleAmountKop: number;
  taxCoeffHundredths: number;
  taxExempt: boolean;
  allocationsCostKop: number;
  printWeightDg: number;
  pricePerGramKop: number;
};

export type OrderMoney = {
  printCostKop: number;
  costKop: number;
  netProfitKop: number;
  payoutKop: number;
  payoutBelowThreshold: boolean;
};

export type OrderProfit = Pick<OrderMoney, "netProfitKop" | "payoutKop" | "payoutBelowThreshold">;

/** Profit and payout for an order whose cost is already known (imported orders, edits of sale amount or flags). */
export function computeProfit(input: {
  saleAmountKop: number;
  taxCoeffHundredths: number;
  taxExempt: boolean;
  costKop: number;
}): OrderProfit {
  const coeff = input.taxExempt ? 100 : input.taxCoeffHundredths;
  const netProfitKop = divRoundHalfUp(input.saleAmountKop * coeff, 100) - input.costKop;
  return {
    netProfitKop,
    payoutKop: Math.max(0, netProfitKop - PAYOUT_DEDUCTION_KOP),
    payoutBelowThreshold: isPayoutBelowThreshold(netProfitKop),
  };
}

/** All order money in integer kopecks; every division rounds a half up (ADR-0005). */
export function computeOrderMoney(input: OrderMoneyInput): OrderMoney {
  const printCostKop = divRoundHalfUp(input.printWeightDg * input.pricePerGramKop, 10);
  const costKop = input.allocationsCostKop + printCostKop;
  return {
    printCostKop,
    costKop,
    ...computeProfit({
      saleAmountKop: input.saleAmountKop,
      taxCoeffHundredths: input.taxCoeffHundredths,
      taxExempt: input.taxExempt,
      costKop,
    }),
  };
}
