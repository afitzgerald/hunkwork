import { spawn } from "node:child_process";
import { once } from "node:events";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [input, ...extra] = process.argv.slice(2);
if (input === "--help") {
  console.log("Usage: npm run preview -- [FILE|-]\nOmit FILE for a built-in sample; use - to read a patch from stdin.");
  process.exit(0);
}
if (extra.length) throw new Error("Expected at most one input file");

const rust = new URL("../../rust/", import.meta.url);
const source = input === "-" ? "-" : input ? resolve(input) : fileURLToPath(new URL("tests/fixtures/multi-file.diff", rust));
const parser = spawn("cargo", [
  "run", "--quiet", "--manifest-path", fileURLToPath(new URL("Cargo.toml", rust)),
  "--features", "cli", "--", "--", source,
], { stdio: [input === "-" ? "inherit" : "ignore", "pipe", "inherit"] });
const chunks = [];
parser.stdout.on("data", chunk => chunks.push(chunk));
const [exit] = await once(parser, "close");
if (exit !== 0) process.exit(exit ?? 1);
const files = Buffer.concat(chunks);

const routes = new Map([
  ["/", ["text/html; charset=utf-8", await readFile(new URL("index.html", import.meta.url))]],
  ["/preview.js", ["text/javascript; charset=utf-8", await readFile(new URL("app.js", import.meta.url))]],
  ["/preview.css", ["text/css; charset=utf-8", await readFile(new URL("preview.css", import.meta.url))]],
  ["/files.json", ["application/json; charset=utf-8", files]],
]);
const modules = new URL("../src/", import.meta.url);
for (const name of await readdir(modules)) {
  const type = name.endsWith(".css") ? "text/css" : "text/javascript";
  routes.set(`/src/${name}`, [`${type}; charset=utf-8`, await readFile(new URL(name, modules))]);
}

const server = createServer((request, response) => {
  const address = server.address();
  const host = `127.0.0.1:${address.port}`;
  const entry = request.method === "GET" && request.headers.host === host && routes.get(request.url);
  if (!entry) return response.writeHead(404).end("Not found");
  const [type, contents] = entry;
  response.writeHead(200, {
    "Content-Type": type,
    "Content-Security-Policy": "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
    "Cache-Control": "no-store",
  }).end(contents);
});
server.listen(Number(process.env.PORT ?? 0), "127.0.0.1");
await once(server, "listening");
console.log(`Hunkwork preview: http://127.0.0.1:${server.address().port}/`);
