import assert from "node:assert/strict";
import test from "node:test";
import { fillItem } from "../src/index.js";

test("a rendered item fills the node with its markup and needs no cleanup", () => {
  const node = { innerHTML: "", textContent: "old" };
  assert.equal(fillItem(node, { render: () => "<b>rows</b>" }), undefined);
  assert.equal(node.innerHTML, "<b>rows</b>");
});

test("a mounted item gets an emptied node and hands back its cleanup", () => {
  const node = { innerHTML: "stale", textContent: "stale" };
  let cleaned = 0;
  const cleanup = fillItem(node, {
    render: () => assert.fail("mount wins over render"),
    mount(target) {
      assert.equal(target, node);
      assert.equal(target.textContent, "");
      return () => cleaned++;
    },
  });
  cleanup();
  assert.equal(cleaned, 1);
  assert.equal(fillItem(node, { mount: () => "not a function" }), undefined);
});
