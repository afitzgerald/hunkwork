import { createDiffSearch, fileOrder, maxRenderedLines, renderPatch, stepFile } from "/src/index.js";

const get = id => document.getElementById(id);
const list = get("files");
const patch = get("patch");
const find = createDiffSearch();
const viewed = new Set();
const buttons = new Map();
let files = [];
let selected;

function draw() {
  get("path").textContent = selected?.path ?? "No changed files";
  for (const [path, button] of buttons) {
    button.setAttribute("aria-current", selected?.path === path ? "true" : "false");
    button.classList.toggle("viewed", viewed.has(path));
  }
  const reviewing = get("review").checked;
  get("previous").disabled = !stepFile(files, selected?.path, -1).path;
  get("next").disabled = !selected || (!reviewing && !stepFile(files, selected.path, 1).path);
  get("next").textContent = reviewing && files.every(file => file.path === selected?.path || viewed.has(file.path))
    ? "Finish review" : "Next file";
  get("progress").textContent = reviewing ? `${viewed.size} of ${files.length} viewed` : "";
  const hideWhitespace = get("spaces").checked;
  patch.innerHTML = selected ? renderPatch(selected, {
    split: get("split").checked, wrap: get("wrap").checked, highlightsSyntax: get("syntax").checked,
    hideWhitespace, pinHunks: true,
  }) : "";
  find.update(files, hideWhitespace, maxRenderedLines);
  if (selected) find.paint(patch, selected.path);
  get("matches").textContent = find.summary();
}

function choose(path) {
  selected = files.find(file => file.path === path);
  draw();
}

function step(direction) {
  if (!selected) return;
  const result = stepFile(files, selected.path, direction, get("review").checked ? viewed : undefined);
  if (result.path) choose(result.path);
  else if (result.finished) {
    draw();
    get("progress").textContent = "All files viewed";
  }
}

get("previous").addEventListener("click", () => step(-1));
get("next").addEventListener("click", () => step(1));
for (const name of ["split", "wrap", "syntax", "spaces", "review"]) get(name).addEventListener("change", draw);
get("size").addEventListener("input", ({ target }) => {
  patch.style.setProperty("--diff-font-size", `${target.valueAsNumber}px`);
});
get("query").addEventListener("input", ({ target }) => {
  find.setQuery(target.value);
  draw();
});
get("find").addEventListener("submit", event => {
  event.preventDefault();
  const match = find.step(selected?.path, event.submitter?.dataset.direction === "previous" ? -1 : 1);
  if (!match) return;
  choose(match.path);
  patch.querySelector("mark.current-match")?.scrollIntoView({block: "center", inline: "nearest"});
});

try {
  const response = await fetch("/files.json");
  if (!response.ok) throw new Error("Could not read file changes");
  files = fileOrder(await response.json());
  for (const file of files) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = file.path;
    button.addEventListener("click", () => choose(file.path));
    buttons.set(file.path, button);
    item.append(button);
    list.append(item);
  }
  choose(files.find(file => file.patch)?.path ?? files[0]?.path);
} catch (error) {
  get("path").textContent = error.message;
}
