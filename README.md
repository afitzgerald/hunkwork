# Hunkwork

Hunkwork parses, generates, and displays Git diffs. The Rust crate and the browser
package share a file-change shape, so a patch parsed by Rust can go straight to the
viewer. An app that already receives per-file patches can pass them straight in.

| Package | Use it for |
| --- | --- |
| [`hunkwork`](rust/) | Parse raw `git diff` / `git show` output, generate unified patches from two text revisions, or convert a patch to JSON with the CLI. |
| [`@afitzgerald/hunkwork-web`](web/) | Render split or unified patches, highlight and search text, reveal unchanged context, and display before/after previews. Native ES modules with no runtime dependencies. |

## Standalone preview

With Cargo and Node installed, run from the checkout:

```sh
npm --prefix web run preview                     # bundled Git fixture
npm --prefix web run preview -- /path/to/diff     # saved patch
git diff | npm --prefix /path/to/hunkwork/web run preview -- -
```

Open the loopback URL it prints. The preview builds the Rust CLI, parses the input
once, and serves the browser viewer locally. Stop it with Ctrl+C. The preview
doesn't have access to the original file revisions, so it can't reveal unchanged
lines omitted by Git or display the original images. Hosts that supply those
revisions can use the context and image APIs.

## Swift DiffKit parity

Hunkwork uses the original Swift fixtures for raw Git parsing, including combined
diffs projected against the first parent, binary and mode-only changes, rename and
copy paths, and symlink replacements. The web package supports line anchors,
sticky hunk headings, a render limit, review stepping, cancellable search, and
before/after previews.

- **Markdown and Mermaid rendering:** supply your app's renderer to the comparison
  view. When none is supplied, the view shows escaped source. This keeps Markdown
  sanitization, media loading, and diagram execution under the host's policy and
  avoids forcing a renderer and its assets on diff-only consumers.
- **Platform controls:** zoom is a CSS variable, and row hooks let the host bind
  clicks, hover controls, and attachments. The preview has a size control. Native
  SwiftUI gestures, Liquid Glass controls, and app keyboard bindings stay in the
  platform layer, where they can coexist with text selection and navigation.
- **Limit policy:** the standalone renderer defaults to 20,000 rows. Hosts that
  virtualize rows can render complete patches in chunks.

Package from a local checkout with `cargo package` in `rust/` or `npm pack` in
`web/`. The packages don't need to be installed together.

## GitHub releases

To use a release, pin the same tag in either package:

```toml
# Cargo.toml
hunkwork = { git = "https://github.com/afitzgerald/hunkwork.git", tag = "v0.2.0" }
```

```sh
npm install https://github.com/afitzgerald/hunkwork/releases/download/v0.2.0/afitzgerald-hunkwork-web-0.2.0.tgz
```

After pushing the release commit to `main`, run this from a clean checkout with
Rust, Node, and an authenticated GitHub CLI:

```sh
node scripts/release.mjs --dry-run  # test and package locally, even before committing
node scripts/release.mjs            # test, create the tag and release, and attach the npm tarball
```

The tag comes from the matching versions in `rust/Cargo.toml` and `web/package.json`.
For subsequent patch releases, run `node scripts/release.mjs --bump-patch` to
increment both versions together (`0.1.0` → `0.1.1`). Commit and push the two
manifests, then run the release command again. The script checks that the local
commit matches GitHub's `main`. If tagging succeeds but creating the release fails,
rerun from the same commit. The script does not publish to crates.io or npm.
