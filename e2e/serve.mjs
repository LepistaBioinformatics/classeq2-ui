/** Serves the export under /classeq2-ui/, as GitHub Pages does. */
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const BASE = "/classeq2-ui";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".txt": "text/plain" };
const isDirectory = (file) => statSync(file, { throwIfNoEntry: false })?.isDirectory();

createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  let file = path.join("out", path.normalize(pathname.slice(BASE.length)));
  if (isDirectory(file)) file = path.join(file, "index.html");
  if (!pathname.startsWith(`${BASE}/`) || !statSync(file, { throwIfNoEntry: false })) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(response);
}).listen(4173, "127.0.0.1");
