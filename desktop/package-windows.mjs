// Repackage the offline build with a multi-resolution Windows shortcut icon.
// Run with Node on the Ubuntu desktop. No network or package install needed.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import "../build.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "tidal-portable-"));
const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
try {
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((size, i) => {
    const path = join(dir, size + ".png");
    execFileSync("gdk-pixbuf-thumbnailer", ["-s", String(size), join(root, "assets/tidal.svg"), path]);
    const png = readFileSync(path);
    if (png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) throw Error("Icon size mismatch");
    const start = 6 + i * 16;
    header[start] = header[start + 1] = size % 256;
    header.writeUInt16LE(1, start + 4);
    header.writeUInt16LE(32, start + 6);
    header.writeUInt32LE(png.length, start + 8);
    header.writeUInt32LE(offset, start + 12);
    offset += png.length;
    return png;
  });
  writeFileSync(join(dir, "Tidal.ico"), Buffer.concat([header, ...images]));
  copyFileSync(join(root, "index.html"), join(dir, "Tidal.html"));
  copyFileSync(join(root, "LICENSE"), join(dir, "LICENSE.txt"));
  const extras = ["Install Tidal.cmd", "Read me.txt"];
  for (const file of extras) copyFileSync(join(root, "desktop/windows", file), join(dir, file));
  const archive = "Tidal-Windows.zip";
  execFileSync("zip", ["-q", "-9", archive, "Tidal.html", "Tidal.ico", ...extras, "LICENSE.txt"], {cwd:dir});
  copyFileSync(join(dir, archive), join(root, archive));
} finally {
  rmSync(dir, {recursive:true,force:true});
}
