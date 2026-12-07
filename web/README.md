# Hunkwork for the web

Hunkwork's dependency-free JavaScript package. It uses native ES modules and runs in a
browser or webview without a bundler. To use it directly, serve `src/` alongside your app
and include `src/patch.css`. To use it with a package manager, run `npm pack` in `web/`
and install the resulting tarball.

```html
<link rel="stylesheet" href="./hunkwork/patch.css">
<div id="diff"></div>
<script type="module">
  import { renderPatch } from "./hunkwork/index.js";

  const file = {
    path: "hello.js",
    status: "modified",
    patch: '@@ -1 +1 @@\n-console.log("Hello");\n+console.log("Hello, world");',
  };
  document.querySelector("#diff").innerHTML = renderPatch(file, { split: true, wrap: true });
</script>
```

## API

- `patchLines`, `alignedFile`, `inlineRanges`, and `patchRows`: parse unified hunks,
  pair removed and added lines, and locate word-level changes. A file has a `path`
  and a `patch`, with optional `status`, `binary`, and `previousPath`.
- `renderPatch(file, options)`: returns markup. The host can supply `rows` to render
  a chunk, or `context` with the lines of the new revision for syntax highlighting
  revealed context. `rowClass(line)` appends a class suffix (include a leading
  space). `renderAccessory(line)` adds controls, and
  `renderAttachment(...[line, side])` adds markup under a row. Split callbacks
  can receive an undefined line for a blank half. The renderer escapes patch text;
  host callbacks must escape any text they interpolate into their own markup.
  `pinHunks` gives the file its own scroll area with sticky hunk headers. `maxLines`
  defaults to 20,000 for a whole file or `Infinity` when the host supplies chunks.
- `patchState`: distinguishes binary files, missing patches, empty patches,
  whitespace-only changes, and text. `commentAnchor`, `lineAnchor`, `threadAnchors`,
  and `nextAnchor` address a line by side and line number.
- `highlightFile` and `patchHighlighter`: highlight a complete file or a patch with
  separate syntax state on each side.
- `createDiffSearch` and `changeGroups` / `walkChange`: find text or step between changes.
  `findMatches` is cancellable with an `AbortSignal` and does not need the DOM.
- `createDiffContext({readText, onReady})` and `contextSections`: reveal unchanged
  lines. The host passes a revision descriptor to `select`; `readText` receives that
  descriptor plus `path` and returns text from the new side.
- `createDiffStream`, `patchColumns`, and `contextColumns`: window a multi-file view
  and size its code columns. The host owns the scroll container and file headers.
  Each stream item supplies its content with `render()`, which returns markup, or with
  `mount(node)`, which renders into the node itself (for example a Vue or React root)
  and may return a cleanup function. The stream runs the cleanup before it refills
  or drops the node. `fillItem(node, item)` applies the same rule.
- `fileOrder`, `fileTreeRows`, and `filesConflictingWithBase`: organize changed files.
- `stepFile`: follow display order or pass a `Set` of viewed paths to skip and wrap.
- `renderComparison` (`comparison.css`): before/after views for Markdown and raster
  images. Supply a `before` and `after` descriptor with `ref`, `status` (`"ready"`
  when available), and either `text` or `mime`, `base64`, and an optional byte count.
  A custom `renderMarkdown` returns trusted host-rendered HTML; without one, the
  comparison shows escaped text. `observePreviewImages` adds size and error handling.

Use parsed JSON from the Rust CLI or pass already structured file changes from
your provider. The host owns patch retrieval, review state, and surrounding UI. CSS variables such
as `--diff-font-size`, `--good`, `--danger`, and `--surface` let the host theme the patch.
