import assert from "node:assert/strict";
import test from "node:test";
import UserIdentity from "./UserIdentity.js";

test("UserIdentity requires unique email but not a unique role/account pair", () => {
  const indexes = UserIdentity.schema.indexes();
  const emailIndex = indexes.find(([keys]) => keys.email === 1);
  const roleUserIdIndex = indexes.find(
    ([keys]) => keys.role === 1 && keys.userId === 1
  );

  assert.ok(emailIndex);
  assert.equal(emailIndex[1].unique, true);
  assert.equal(roleUserIdIndex, undefined);
});
