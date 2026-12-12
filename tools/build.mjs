// Builds the public, encrypted site from the private source in src/.
//   node tools/build.mjs        -> writes index.html, app.enc, src.enc in the repo root
// The key is read from the file .key (never committed). Only encrypted files are published.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { pbkdf2Sync, randomBytes, createCipheriv } from "node:crypto";
import { gzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), src = join(root, "src");
const ROUNDS = 600000;
const key0 = readFileSync(join(root, ".key"), "utf8").trim();
if (key0.length < 12) throw new Error(".key is missing or too short");

// keep the same salt between builds so a phone that is already unlocked stays unlocked
let salt = randomBytes(16);
const appEnc = join(root, "app.enc");
if (existsSync(appEnc)) try { salt = Buffer.from(JSON.parse(readFileSync(appEnc, "utf8")).salt, "base64"); } catch (e) {}
const key = pbkdf2Sync(key0.normalize("NFKC"), salt, ROUNDS, 32, "sha256");

function seal(buf) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(gzipSync(buf, { level: 9 })), c.final(), c.getAuthTag()]);
  return JSON.stringify({ v: 1, rounds: ROUNDS, salt: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") });
}

// 1. the app: one bundle of title + css + body + js
const html = readFileSync(join(src, "index.html"), "utf8");
const css = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map(m => readFileSync(join(src, m[1]), "utf8")).join("\n");
const js = [...html.matchAll(/<script[^>]+src="([^"]+)"[^>]*><\/script>/g)].map(m => readFileSync(join(src, m[1]), "utf8")).join("\n;\n");
const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)[1].replace(/<script[\s\S]*?<\/script>/g, "").trim();
const title = (/<title>([^<]*)<\/title>/.exec(html) || [, "Study"])[1];
writeFileSync(appEnc, seal(Buffer.from(JSON.stringify({ title, css, body, js }))));

// 2. an encrypted backup of the source itself, so nothing is lost if this computer is
const files = {};
(function walk(dir, rel) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), r = rel ? rel + "/" + f : f;
    if (statSync(p).isDirectory()) walk(p, r); else files[r] = readFileSync(p).toString("base64");
  }
})(src, "");
writeFileSync(join(root, "src.enc"), seal(Buffer.from(JSON.stringify(files))));

// 3. the loader page (contains nothing but the unlock screen)
writeFileSync(join(root, "index.html"), readFileSync(join(root, "tools", "loader.html"), "utf8"));
console.log(`built: app.enc ${statSync(appEnc).size} bytes, src.enc ${statSync(join(root, "src.enc")).size} bytes, ${Object.keys(files).length} source files`);
