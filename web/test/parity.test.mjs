import assert from "node:assert/strict";
import test from "node:test";
import {
  commentAnchor, createDiffSearch, findMatches, isImagePath, nextAnchor, patchLines, patchState,
  renderComparison, renderPatch, stepFile, threadAnchors,
} from "../src/index.js";

test("context anchors compose on the new side and hold distinct threads on both sides", () => {
  const [, row, removed, added] = patchLines("@@ -12,2 +40,2 @@\n same\n-old\n+new");
  const left = {side: "LEFT", line: 12};
  const right = {side: "RIGHT", line: 40};
  assert.deepEqual(commentAnchor(row), right);
  assert.deepEqual(commentAnchor(removed), {side: "LEFT", line: 13});
  assert.deepEqual(commentAnchor(added), {side: "RIGHT", line: 41});
  assert.deepEqual(threadAnchors(row, row), [left, right]);
  assert.deepEqual(nextAnchor([left, right], right), left);
});

test("file notices distinguish binary, unavailable, empty, filtered, and capped patches", () => {
  const metadata = {path: "sample.txt"};
  for (const [fields, state, message] of [
    [{binary: true, patch: null}, "binary", /Binary file/],
    [{patch: null}, "missing", /No patch available/],
    [{patch: ""}, "empty", /no text changes/],
    [{patch: "@@ -1 +1 @@\n- a\n+a"}, "whitespace", /Only whitespace changed/],
  ]) {
    const file = {...metadata, ...fields};
    assert.equal(patchState(file, true), state);
    assert.match(renderPatch(file, {hideWhitespace: true}), message);
  }
  const patch = "@@ -1 +1 @@\r\n-a\rb\r\n+new\r\n";
  assert.equal(patchLines(patch)[1].text, "a\rb");
  const capped = renderPatch({...metadata, patch}, {maxLines: 2, pinHunks: true});
  assert.match(capped, /Diff cut short after 2 lines/);
  assert.match(capped, /diff-sticky-range/);
  assert.doesNotMatch(capped, /data-diff-line="2"/);
  const search = createDiffSearch();
  search.setQuery("new");
  search.update([{...metadata, patch}], false, 2);
  assert.equal(search.summary(), "No results");
});

test("review stepping wraps, skips viewed files, and can finish", () => {
  const files = ["a", "b", "c"].map(path => ({path}));
  const viewed = new Set(["b"]);
  assert.deepEqual(stepFile(files, "c", 1, viewed), {path: "a"});
  assert.deepEqual(stepFile(files, "c", -1, viewed), {path: "b"});
  assert.deepEqual(stepFile(files, "a", 1, viewed), {finished: true});
});

test("before and after views accept host Markdown and validate raster images", () => {
  const markdown = renderComparison({
    path: "README.md", kind: "markdown",
    before: {status: "ready", text: "old", ref: "base"},
    after: {status: "ready", text: "new", ref: "head"},
    renderMarkdown: text => `<em>${text}</em>`,
  });
  assert.match(markdown, /<em>old<\/em>/);
  assert.match(markdown, /<em>new<\/em>/);
  assert.equal(isImagePath("dir/Example.PNG"), true);
  assert.equal(isImagePath("dir/Example.svg"), false);
  const image = renderComparison({
    path: "image.png", kind: "image", before: {missing: "Not in base"},
    after: {status: "ready", mime: "image/png", base64: "abcd", bytes: 3},
  });
  assert.match(image, /data:image\/png;base64,abcd/);
  assert.match(image, /Not in base/);
  assert.doesNotMatch(renderComparison({
    kind: "image", after: {status: "ready", mime: "image/svg+xml", base64: "abcd"},
  }), /<img /);
});

test("background find matches literal text in order and supports cancellation", async () => {
  const one = {path: "one", patch: "@@ -1 +1 @@\n-. OLD\n+. new"};
  assert.deepEqual(await findMatches([one], ". NEW"), [{path: "one", row: 2, from: 0, to: 5, index: 0}]);
  const many = {path: "many", patch: "@@ -1 +1 @@\n" + "+content\n".repeat(2050)};
  const controller = new AbortController();
  const pending = findMatches([many], "content", {signal: controller.signal});
  controller.abort();
  await assert.rejects(pending, {name: "AbortError"});
});
