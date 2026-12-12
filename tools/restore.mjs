// Restores the private source folder src/ from the encrypted backup src.enc.
//   node tools/restore.mjs      (needs the key in the file .key)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pbkdf2Sync, createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const d = JSON.parse(readFileSync(join(root, "src.enc"), "utf8")), b = s => Buffer.from(s, "base64");
const key = pbkdf2Sync(readFileSync(join(root, ".key"), "utf8").trim().normalize("NFKC"), b(d.salt), d.rounds, 32, "sha256");
const ct = b(d.ct), dc = createDecipheriv("aes-256-gcm", key, b(d.iv));
dc.setAuthTag(ct.subarray(ct.length - 16));
const files = JSON.parse(gunzipSync(Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()])).toString());
for (const [p, v] of Object.entries(files)) { const out = join(root, "src", p); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, b(v)); }
console.log("restored", Object.keys(files).length, "files into src/");
