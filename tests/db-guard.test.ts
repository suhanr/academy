import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "./helpers/db";

describe("assertTestDatabase", () => {
  it("accepts a database whose name ends with _test", () => {
    expect(() =>
      assertTestDatabase("postgresql://u:p@localhost:5432/academy_test"),
    ).not.toThrow();
    expect(() =>
      assertTestDatabase("postgresql://u:p@localhost:5432/academy_test?schema=public"),
    ).not.toThrow();
  });

  it("refuses a non-test database", () => {
    expect(() => assertTestDatabase("postgresql://u:p@localhost:5432/academy")).toThrow(
      /_test/,
    );
    expect(() =>
      assertTestDatabase("postgresql://u:p@localhost:5432/academy_test_prod"),
    ).toThrow(/_test/);
  });

  it("refuses a missing or malformed url", () => {
    expect(() => assertTestDatabase(undefined)).toThrow();
    expect(() => assertTestDatabase("")).toThrow();
    expect(() => assertTestDatabase("not a url")).toThrow();
  });
});
