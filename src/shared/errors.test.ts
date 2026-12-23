import { describe, expect, it } from "vitest";
import { AppError } from "./errors";

describe("AppError", () => {
  it("carries a code and a message", () => {
    const error = new AppError("NOT_FOUND", "Order not found");
    expect(error.code).toBe("NOT_FOUND");
    expect(error.message).toBe("Order not found");
  });
});
