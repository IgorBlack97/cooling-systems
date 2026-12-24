import { describe, expect, it } from "vitest";
import { AppError, validationError } from "./errors";

describe("AppError", () => {
  it("carries a code and a message", () => {
    const error = new AppError("NOT_FOUND", "Order not found");
    expect(error.code).toBe("NOT_FOUND");
    expect(error.message).toBe("Order not found");
  });
});

describe("validationError", () => {
  it("builds an AppError coded by field", () => {
    const error = validationError("price", "Вкажіть ціну");
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("validation.price");
    expect(error.message).toBe("Вкажіть ціну");
  });
});
