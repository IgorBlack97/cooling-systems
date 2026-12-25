import { beforeEach, expect, test, vi } from "vitest";
import { withTransaction } from "./transaction";

const connection = {
  beginTransaction: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn(),
  release: vi.fn(),
};

vi.mock("./pool", () => ({ getPool: () => ({ getConnection: async () => connection }) }));

beforeEach(() => {
  vi.clearAllMocks();
});

test("commits and releases the connection", async () => {
  await expect(withTransaction(async () => 7)).resolves.toBe(7);

  expect(connection.commit).toHaveBeenCalledOnce();
  expect(connection.rollback).not.toHaveBeenCalled();
  expect(connection.release).toHaveBeenCalledOnce();
});

test("rolls back and releases the connection on an error", async () => {
  await expect(
    withTransaction(async () => {
      throw new Error("boom");
    }),
  ).rejects.toThrow("boom");

  expect(connection.commit).not.toHaveBeenCalled();
  expect(connection.rollback).toHaveBeenCalledOnce();
  expect(connection.release).toHaveBeenCalledOnce();
});
