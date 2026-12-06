#!/usr/bin/env node
// HamDeck APRS bridge — receive-only APRS-IS feed for the HamDeck page.
// Browsers cannot open raw TCP sockets, so this tiny local server connects to
// APRS-IS (read-only, passcode -1) with a range filter around your station and
// serves the raw packets over HTTP with CORS enabled. It also serves hamdeck.html
// at http://localhost:8073/ and relays SondeHub for pages opened as file://.
//
// Usage:  node aprs-bridge.mjs            (listens on http://localhost:8073)
//         node aprs-bridge.mjs --port 8080 --server euro.aprs2.net --call SP5ABC
// On a server it stays on 127.0.0.1 and nginx in front of it handles the domain and HTTPS.
// No dependencies. Requires Node.js 18+.

import net from "node:net";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg("port", 8073);
const SERVER = arg("server", "rotate.aprs2.net");
const APRS_PORT = 14580;
const MAX_PACKETS = 5000;
const MAX_AGE_MS = 3 * 3600e3;

let sock = null, connected = false, connecting = false, serverName = "", buf = "";
// --call fixes the (receive-only) APRS-IS login; useful on a public server so visitors' settings don't change it
const FIXED_CALL = (arg("call", "") || "").toUpperCase();
let filter = null, login = FIXED_CALL || "N0CALL", lastRequest = 0, seq = 0;
const packets = []; // {id, t, raw}

function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }

function connect() {
  if (connecting || connected || !filter) return;
  connecting = true;
  log(`Łączenie z ${SERVER}:${APRS_PORT} (filtr ${filter})…`);
  sock = net.createConnection({ host: SERVER, port: APRS_PORT });
  sock.setEncoding("utf8");
  sock.setKeepAlive(true, 60e3);
  sock.on("connect", () => {
    connected = true; connecting = false;
    sock.write(`user ${login} pass -1 vers HamDeck-Bridge 1.0 filter ${filter}\r\n`);
    log("Połączono. Tryb tylko-odbiór.");
  });
  sock.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1);
      if (!line) continue;
      if (line.startsWith("#")) { const m = line.match(/server (\S+)/); if (m) serverName = m[1]; continue; }
      packets.push({ id: ++seq, t: Date.now(), raw: line });
    }
    const cut = Date.now() - MAX_AGE_MS;
    while (packets.length > MAX_PACKETS || (packets.length && packets[0].t < cut)) packets.shift();
  });
  const down = (why) => {
    if (!connected && !connecting) return;
    connected = false; connecting = false; sock?.destroy(); sock = null;
    log("Rozłączono:", why, "— ponowna próba za 15 s");
    setTimeout(() => { if (Date.now() - lastRequest < 10 * 60e3) connect(); }, 15e3);
  };
  sock.on("error", (e) => down(e.message));
  sock.on("close", () => down("close"));
}

// Several pages (tabs, stations) may ask for different areas: the APRS-IS filter
// is the union of every area requested in the last 3 minutes; each page drops
// packets outside its own range.
const wanted = new Map(); // "r/lat/lon/range" -> last request time
function setFilter(lat, lon, range, call) {
  const now = Date.now();
  wanted.set(`r/${lat.toFixed(3)}/${lon.toFixed(3)}/${Math.round(range)}`, now);
  for (const [k, t] of wanted) if (now - t > 3 * 60e3) wanted.delete(k);
  if (!FIXED_CALL && call && /^[A-Z0-9]{3,7}(-\d{1,2})?$/.test(call)) login = call;
  const f = [...wanted.keys()].sort().join(" ");
  if (f === filter) return;
  filter = f;
  if (connected) { sock.write(`#filter ${f}\r\n`); log("Filtr:", f); }
  else connect();
}

// The page itself is served from this folder (http://localhost:PORT/), because some data
// sources refuse pages opened as file://. Only plain files next to this script are served.
const DIR = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript",".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
function serveFile(u, res) {
  const name = u.pathname === "/" ? "hamdeck.html" : decodeURIComponent(u.pathname.slice(1));
  if (!/^[\w.-]+$/.test(name) || !TYPES[path.extname(name)]) { res.writeHead(404); return res.end("Nie znaleziono"); }
  fs.readFile(path.join(DIR, name), (err, data) => {
    if (err) { res.writeHead(404); return res.end("Nie znaleziono"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(name)], "Cache-Control": "no-cache" });
    res.end(data);
  });
}
// SondeHub refuses pages opened as file:// — a page opened that way fetches it through here.
async function proxySondeHub(u, res) {
  const rest = u.pathname.slice("/sondehub/".length);
  if (!/^[\w/.-]*$/.test(rest)) { res.writeHead(400); return res.end("bad path"); }
  try {
    const r = await fetch(`https://api.v2.sondehub.org/${rest}${u.search}`, { headers: { "User-Agent": "HamDeck-Bridge/1.0" } });
    const body = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, { "Content-Type": r.headers.get("content-type") || "application/json", "Cache-Control": "no-store" });
    res.end(body);
  } catch (e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
}

// PSK Reporter's query API has no CORS and asks clients to poll at most every 5 minutes,
// so reports are fetched here and cached per callsign and direction.
const pskCache = new Map(); // "tx|CALL" -> {t, status, body}
async function proxyPsk(u, res) {
  const role = u.searchParams.get("role") === "rx" ? "rx" : "tx";
  const call = (u.searchParams.get("call") || "").toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(call)) { res.writeHead(400); return res.end("bad call"); }
  const key = role + "|" + call, hit = pskCache.get(key);
  if (!hit || Date.now() - hit.t > 5 * 60e3) {
    const q = `${role === "tx" ? "senderCallsign" : "receiverCallsign"}=${call}&flowStartSeconds=-1800&rronly=1&noactive=1`;
    try {
      const r = await fetch(`https://retrieve.pskreporter.info/query?${q}`, { headers: { "User-Agent": "HamDeck-Bridge/1.0" } });
      const body = await r.text();
      if (r.ok || !hit) pskCache.set(key, { t: Date.now(), status: r.status, body });
      if (!r.ok) log(`PSK Reporter: HTTP ${r.status} dla ${call}`);
    } catch (e) { if (!hit) { res.writeHead(502); return res.end(e.message); } }
  }
  const c = pskCache.get(key);
  res.writeHead(c.status, { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store" });
  res.end(c.body);
}

http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  if (u.pathname.startsWith("/sondehub/")) return proxySondeHub(u, res);
  if (u.pathname === "/pskr") return proxyPsk(u, res);
  if (u.pathname !== "/packets") return serveFile(u, res);
  lastRequest = Date.now();
  const lat = parseFloat(u.searchParams.get("lat")), lon = parseFloat(u.searchParams.get("lon"));
  const range = Math.min(1000, Math.max(5, parseFloat(u.searchParams.get("range")) || 100));
  if (isFinite(lat) && isFinite(lon)) setFilter(lat, lon, range, (u.searchParams.get("call") || "").toUpperCase());
  if (!connected && !connecting) connect();
  const since = +u.searchParams.get("since") || 0;
  const out = packets.filter((p) => p.id > since);
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ connected, server: serverName || SERVER, filter, last: seq, packets: out }));
}).on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.log(`Port ${PORT} jest zajęty: mostek prawdopodobnie już działa w innym oknie.`);
    console.log("Zamknij tamto okno albo uruchom z innym portem: node aprs-bridge.mjs --port 8074");
  } else console.log("Błąd serwera:", e.message);
  process.exit(1);
}).listen(PORT, "127.0.0.1", () => {
  log(`HamDeck działa: otwórz http://localhost:${PORT}/ w przeglądarce`);
  log("To okno możesz zminimalizować. Zamknięcie go wyłącza APRS i pobieranie danych SondeHub.");
});
