import test from "node:test";
import assert from "node:assert/strict";
import { AccountSession, accountSaveKey } from "./AccountSession";
test("guest and distinct account UIDs have independent saves", () => {
  const store = new Map<string, number>();
  store.set(accountSaveKey(null), 1000);
  store.set(accountSaveKey("alice"), 1920);
  store.set(accountSaveKey("bob"), 350);
  assert.equal(store.get(accountSaveKey(null)), 1000);
  assert.equal(store.get(accountSaveKey("alice")), 1920);
  assert.equal(store.get(accountSaveKey("bob")), 350);
  assert.notEqual(accountSaveKey("alice"), accountSaveKey("ALICE"));
});
test("no cloud write before verified load, during transition, or for another UID", () => {
  const s = new AccountSession();
  s.start("alice");
  assert.equal(s.canSync("alice"), false);
  s.finish("bob", true);
  assert.equal(s.canSync("alice"), false);
  s.finish("alice", true);
  assert.equal(s.canSync("alice"), true);
  assert.equal(s.canSync("bob"), false);
  s.beginTransition();
  assert.equal(s.canSync("alice"), false);
  assert.equal(s.canSync("bob"), false);
  s.cancelTransition();
  assert.equal(s.canSync("alice"), true);
});
test("offline account never uploads defaults, guest cannot sync", () => {
  const s = new AccountSession();
  s.start("bob");
  s.finish("bob", false);
  assert.equal(s.canSync("bob"), false);
  assert.equal(s.storageKey, accountSaveKey("bob"));
  s.start(null);
  s.finish(null, false);
  assert.equal(s.canSync(null), false);
  assert.equal(s.storageKey, "utlw_save_v1");
});
