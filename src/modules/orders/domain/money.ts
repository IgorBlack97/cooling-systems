import { divRoundHalfUp } from "../../../shared/money";

/** Payouts to the father start after this much net profit (100 UAH). */
export const PAYOUT_DEDUCTION_KOP = 10_000;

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

/** All order money in integer kopecks; every division rounds a half up (ADR-0005). */
export function computeOrderMoney(input: OrderMoneyInput): OrderMoney {
  const printCostKop = divRoundHalfUp(input.printWeightDg * input.pricePerGramKop, 10);
  const costKop = input.allocationsCostKop + printCostKop;
  const coeff = input.taxExempt ? 100 : input.taxCoeffHundredths;
  const taxedKop = divRoundHalfUp(input.saleAmountKop * coeff, 100);
  const netProfitKop = taxedKop - costKop;
  return {
    printCostKop,
    costKop,
    netProfitKop,
    payoutKop: Math.max(0, netProfitKop - PAYOUT_DEDUCTION_KOP),
    payoutBelowThreshold: netProfitKop < PAYOUT_DEDUCTION_KOP,
  };
}
