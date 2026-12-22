// Mellomtjener som viser prototypen på den ekte ki.norge.no.
//
// Sender alt videre til ki.norge.no-frontenden som kjører lokalt (standard
// http://localhost:4321), og legger prototypen inn i hver HTML-side. Prototypens
// egne filer serveres under /_proto/ på samme adresse, så oversiktssiden og
// nettsiden deler localStorage. Bare for lokal testing: lytter på 127.0.0.1.
//
//   node proxy.mjs [port] [mål]      standard: 8090 http://localhost:4321

import http from "node:http";
import net from "node:net";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2] || 8090);
const TARGET = new URL(process.argv[3] || "http://localhost:4321");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

const INJECT = `
<link rel="stylesheet" href="/_proto/embed.css">
<script src="/_proto/data.js"></script>
<script src="/_proto/search.js"></script>
<script src="/_proto/content/ki.js" defer></script>
<script src="/_proto/embed.js" defer></script>
`;

// Prototypens filer. Bare filer i mappen, aldri utenfor.
async function serveProto(req, res) {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/_proto") {
    res.writeHead(302, { location: "/_proto/" }).end();
    return;
  }
  let rel = decodeURIComponent(url.pathname.replace(/^\/_proto\/?/, "")) || "index.html";
  const file = normalize(join(ROOT, rel));
  if (!file.startsWith(ROOT + "/") || rel.split("/").some((p) => p.startsWith(".")) || rel.startsWith("tools/")) {
    res.writeHead(404).end("Ikke funnet");
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404).end("Ikke funnet");
  }
}

function proxy(req, res) {
  const headers = { ...req.headers, host: TARGET.host, "accept-encoding": "identity" };
  const up = http.request(
    { hostname: TARGET.hostname, port: TARGET.port, path: req.url, method: req.method, headers },
    (upRes) => {
      const h = { ...upRes.headers };
      delete h["content-security-policy"];
      delete h["content-security-policy-report-only"];
      delete h["strict-transport-security"];
      if (h.location) h.location = h.location.replace(TARGET.origin, `http://localhost:${PORT}`);
      const isHtml = (h["content-type"] || "").includes("text/html");
      if (!isHtml) {
        res.writeHead(upRes.statusCode, h);
        upRes.pipe(res);
        return;
      }
      const chunks = [];
      upRes.on("data", (c) => chunks.push(c));
      upRes.on("end", () => {
        let html = Buffer.concat(chunks).toString("utf8");
        html = html.replace(/<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi, "");
        html = html.includes("</head>") ? html.replace("</head>", INJECT + "</head>") : INJECT + html;
        delete h["content-length"];
        delete h["transfer-encoding"];
        h["cache-control"] = "no-store";
        // /sok finnes ikke på nettstedet: siden får nettstedets oppsett fra 404-siden, og prototypen fyller den.
        const status = new URL(req.url, "http://x").pathname === "/sok" ? 200 : upRes.statusCode;
        res.writeHead(status, h);
        res.end(html);
      });
    },
  );
  up.on("error", () => {
    res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end(`Får ikke kontakt med ${TARGET.origin}. Kjører ki.norge.no-frontenden?`);
  });
  req.pipe(up);
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/_proto")) serveProto(req, res);
  else proxy(req, res);
});

// Vite sin websocket for oppdatering under utvikling.
server.on("upgrade", (req, socket, head) => {
  const up = net.connect(Number(TARGET.port), TARGET.hostname, () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`];
    for (const [k, v] of Object.entries(req.headers)) lines.push(`${k}: ${k === "host" ? TARGET.host : v}`);
    up.write(lines.join("\r\n") + "\r\n\r\n");
    if (head && head.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on("error", () => socket.destroy());
  socket.on("error", () => up.destroy());
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`ki.norge.no med prototypen:  http://localhost:${PORT}/`);
  console.log(`Oversikt:                    http://localhost:${PORT}/_proto/`);
  console.log(`Sender videre til:           ${TARGET.origin}`);
});
