import { expect, test } from "vitest";
import { assertTestDatabase } from "../src/database";
test("database guard rejects normal, unequal, malformed and misleading URLs", () => {
  for (const [url, other] of [
    [undefined, undefined],
    ["postgres://x@y/caffeinawa", "postgres://x@y/caffeinawa"],
    ["postgres://x@y/test", "postgres://x@y/other_test"],
    ["https://x/test", "https://x/test"],
    ["postgres://x/y%zztest", "postgres://x/y%zztest"],
  ])
    expect(() => assertTestDatabase(url, other)).toThrow();
  expect(() =>
    assertTestDatabase(
      "postgres://x@y/caffeinawa_test",
      "postgres://x@y/caffeinawa_test",
    ),
  ).not.toThrow();
});
