// What the order form submits; all data is invented.
export function orderForm(overrides: Record<string, unknown> = {}) {
  return {
    ttn: "TEST-0001",
    kitName: "",
    customerName: "Test User",
    phone: "",
    source: "",
    comment: "",
    kitCount: "1",
    weightGrams: "120",
    salePrice: "1600",
    gramPrice: "0,60",
    taxPercent: "7",
    taxExempt: false,
    ownerFeePerKit: "100",
    extraCost: "",
    contractorManual: "",
    parts: [] as { batchId: number; quantity: string }[],
    ...overrides,
  };
}
