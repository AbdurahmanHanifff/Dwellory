import test from "node:test";
import assert from "node:assert/strict";
import { localDate, periodMonth } from "../src/lib/dates.js";

test("calendar helpers use the browser's local date rather than UTC date", () => {
  const yearEnd = new Date(2026, 11, 31, 23, 45);
  const newYear = new Date(2027, 0, 1, 0, 15);
  assert.equal(localDate(yearEnd), "2026-12-31");
  assert.equal(periodMonth(yearEnd), "2026-12-01");
  assert.equal(localDate(newYear), "2027-01-01");
  assert.equal(periodMonth(newYear), "2027-01-01");
});
