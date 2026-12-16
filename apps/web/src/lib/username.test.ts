import assert from "node:assert/strict";
import { test } from "node:test";
import { usernameFilter } from "./username";

test("username lookups are case-insensitive and treat underscores literally", () => {
  assert.deepEqual(usernameFilter("A_B__C"), { equals: "A\\_B\\_\\_C", mode: "insensitive" });
  assert.deepEqual(usernameFilter("Ada123"), { equals: "Ada123", mode: "insensitive" });
});

test("username lookups escape all ILIKE special characters in unvalidated input", () => {
  assert.equal(usernameFilter("%_\\").equals, "\\%\\_\\\\");
  assert.equal(usernameFilter("\\_").equals, "\\\\\\_");
});
