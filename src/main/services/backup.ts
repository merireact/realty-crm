import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import AdmZip from "adm-zip";

export function exportBackup(dbFile: string, photosDir: string, target: string) {
  const zip = new AdmZip();
  const manifest = { format: "realty-crm-backup", version: 1, createdAt: new Date().toISOString() };
  zip.addFile("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2)));
  zip.addLocalFile(dbFile, "", "database.sqlite");
  if (existsSync(photosDir)) zip.addLocalFolder(photosDir, "photos");
  zip.writeZip(target);
}

export function inspectBackup(file: string) {
  const zip = new AdmZip(file);
  const entry = zip.getEntry("manifest.json");
  if (!entry) throw new Error("В архиве нет manifest.json. Это не резервная копия REALTY CRM.");
  const manifest = JSON.parse(entry.getData().toString("utf8"));
  if (manifest.format !== "realty-crm-backup") throw new Error("Формат архива не похож на копию REALTY CRM.");
  const dbEntry = zip.getEntry("database.sqlite");
  if (!dbEntry) throw new Error("В архиве нет базы данных.");
  const temp = path.join(path.dirname(file), `.realty-check-${Date.now()}.sqlite`);
  writeFileSync(temp, dbEntry.getData());
  try {
    const db = new DatabaseSync(temp, { readOnly: true });
    const check = db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string };
    const complexes = db.prepare("select count(*) as n from complexes").get() as { n: number };
    db.close();
    if (check.integrity_check !== "ok") throw new Error("Проверка целостности базы не пройдена.");
    return { manifest, complexes: complexes.n };
  } finally {
    rmSync(temp, { force: true });
  }
}

export function restoreBackup(file: string, dbFile: string, photosDir: string) {
  const info = inspectBackup(file);
  const zip = new AdmZip(file);
  const dbEntry = zip.getEntry("database.sqlite");
  if (!dbEntry) throw new Error("В архиве нет базы.");
  writeFileSync(dbFile, dbEntry.getData());
  rmSync(photosDir, { recursive: true, force: true });
  mkdirSync(photosDir, { recursive: true });
  for (const entry of zip.getEntries()) {
    if (!entry.entryName.startsWith("photos/") || entry.isDirectory) continue;
    const relative = entry.entryName.slice("photos/".length);
    if (relative.includes("..")) continue;
    const dest = path.join(photosDir, relative);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, entry.getData());
  }
  return info;
}

void createReadStream;
void readFileSync;
