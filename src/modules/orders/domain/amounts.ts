import Decimal from "decimal.js";
import { lineCost, type PriceMode, roundMoney } from "@/shared/money";

export type CostPart = {
  priceMode: PriceMode;
  priceAmount: string;
  batchQuantity: number;
  quantity: number;
};

// Amounts are decimal strings with a dot. Rates are the ones saved in the order.
export type AmountsInput = {
  weightGrams: string;
  gramPrice: string;
  salePrice: string;
  taxPercent: string;
  taxExempt: boolean;
  ownerFeePerKit: string;
  extraCost: string;
  kitCount: number;
  parts: readonly CostPart[];
};

export type Amounts = {
  cost: string;
  afterTax: string;
  margin: string;
  contractorAuto: string;
};

// The only order formula: the form previews with it and the server stores its result.
export function calculateAmounts(input: AmountsInput): Amounts {
  const printing = new Decimal(input.weightGrams).times(input.gramPrice);
  const cost = roundMoney(
    input.parts.reduce(
      (sum, part) => sum.plus(lineCost(part.priceMode, part.priceAmount, part.batchQuantity, part.quantity)),
      printing.plus(input.extraCost),
    ),
  );
  const taxPercent = input.taxExempt ? 0 : input.taxPercent;
  const afterTax = roundMoney(new Decimal(input.salePrice).times(new Decimal(100).minus(taxPercent)).dividedBy(100));
  // From the rounded numbers, so what is shown always adds up.
  const margin = roundMoney(new Decimal(afterTax).minus(cost));
  const contractorAuto = roundMoney(new Decimal(margin).minus(new Decimal(input.ownerFeePerKit).times(input.kitCount)));

  return { cost, afterTax, margin, contractorAuto };
}
