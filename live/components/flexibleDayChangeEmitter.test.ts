import { test } from "node:test";
import assert from "node:assert/strict";

import { emitFlexibleDayChanged, subscribeFlexibleDayChanged } from "./flexibleDayChangeEmitter.ts";

test("a subscribed listener is called once per emit", () => {
  let calls = 0;
  const unsubscribe = subscribeFlexibleDayChanged(() => {
    calls += 1;
  });
  emitFlexibleDayChanged();
  emitFlexibleDayChanged();
  assert.equal(calls, 2);
  unsubscribe();
});

test("unsubscribe stops further notifications, without affecting other listeners", () => {
  let a = 0;
  let b = 0;
  const unsubscribeA = subscribeFlexibleDayChanged(() => {
    a += 1;
  });
  const unsubscribeB = subscribeFlexibleDayChanged(() => {
    b += 1;
  });
  emitFlexibleDayChanged();
  unsubscribeA();
  emitFlexibleDayChanged();
  assert.equal(a, 1);
  assert.equal(b, 2);
  unsubscribeB();
});

test("emitting with no subscribers is a no-op, never throws", () => {
  assert.doesNotThrow(() => emitFlexibleDayChanged());
});
