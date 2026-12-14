import { app, BrowserWindow, dialog, ipcMain, protocol, net, shell } from "electron";
import path from "path";
import { pathToFileURL } from "url";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { openDatabase } from "./db/client";
import { seedIfEmpty } from "./seed/load";
import { createStore } from "./services/store";
import { buildOfferPdf } from "./services/pdf";
import { exportBackup, inspectBackup, restoreBackup } from "./services/backup";
import { checkSource, markRunApplied } from "./services/scrape";

protocol.registerSchemesAsPrivileged([{ scheme: "media", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const root = path.join(app.getPath("userData"), "realty-crm");
const dbFile = path.join(root, "realty.sqlite");
const photosDir = path.join(root, "photos");
mkdirSync(photosDir, { recursive: true });

const { sqlite, db } = openDatabase(dbFile);
const store = createStore(db, photosDir);

let photoLookup: (id: string) => Promise<string | null> = (id) => store.photoFile(id);


function fontFile(name: string) {
  const candidates = [
    path.join(app.getAppPath(), "assets", "fonts", name),
    path.join(process.cwd(), "assets", "fonts", name),
    path.join(process.resourcesPath, "fonts", name),
  ];
  return candidates.find((file) => existsSync(file)) ?? candidates[0];
}

async function createWindow() {
  protocol.handle("media", async (request) => {
    try {
      const url = new URL(request.url);
      const id = decodeURIComponent(url.pathname.replace(/^\//, ""));
      const file = await photoLookup(id);
      if (!file) return new Response("missing", { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    } catch {
      return new Response("bad", { status: 400 });
    }
  });
  const preloadPath = path.join(__dirname, "../preload/index.cjs");
  if (!existsSync(preloadPath)) throw new Error(`Не найден preload: ${preloadPath}`);
  await seedIfEmpty(db);
  const icon = [path.join(process.cwd(), "assets/icon.png"), path.join(app.getAppPath(), "assets/icon.png")].find((file) => existsSync(file));
  if (icon && process.platform === "darwin") app.dock.setIcon(icon);
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    title: "REALTY CRM",
    backgroundColor: "#f7f1f3",
    icon,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.webContents.on("preload-error", (_event, failedPath, error) => {
    console.error("preload-error", failedPath, error);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  if (process.env.ELECTRON_RENDERER_URL) await win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else await win.loadFile(path.join(__dirname, "../renderer/index.html"));
}

function ok<T>(data: T) {
  return { ok: true as const, data };
}
function fail(error: unknown) {
  return { ok: false as const, error: error instanceof Error ? error.message : "Ошибка" };
}

ipcMain.handle("settings:get", async () => ok(await store.settings()));
ipcMain.handle("settings:save", async (_e, patch) => {
  try {
    return ok(await store.saveSettings(patch));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("dashboard", async () => ok(await store.dashboard()));
ipcMain.handle("districts:list", async () => ok(await store.districts()));
ipcMain.handle("districts:create", async (_e, payload) => {
  try {
    return ok(await store.createDistrict(payload.name, payload.city ?? ""));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("districts:delete", async (_e, id: string) => {
  try {
    await store.deleteDistrict(id);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("developers:list", async () => ok(await store.developers()));
ipcMain.handle("developers:create", async (_e, payload) => {
  try {
    return ok(await store.createDeveloper(payload.name, payload.phone ?? ""));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("complexes:list", async () => ok(await store.complexes()));
ipcMain.handle("complexes:get", async (_e, id: string) => ok(await store.complex(id)));
ipcMain.handle("complexes:create", async (_e, payload) => {
  try {
    return ok(await store.createComplex(payload));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("complexes:update", async (_e, payload) => {
  try {
    await store.updateComplex(payload.id, payload.patch);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("complexes:delete", async (_e, id: string) => {
  try {
    await store.deleteComplex(id);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("apartments:save", async (_e, payload) => {
  try {
    return ok(await store.saveApartment(payload));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("apartments:delete", async (_e, id: string) => {
  try {
    await store.deleteApartment(id);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("apartments:bulk", async (_e, payload) => {
  try {
    await store.bulkStatus(payload.ids, payload.status);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("programs:save", async (_e, payload) => {
  try {
    return ok(await store.saveProgram(payload));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("programs:delete", async (_e, id: string) => {
  try {
    await store.deleteProgram(id);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("photos:add", async (_e, complexId: string) => {
  try {
    const result = await dialog.showOpenDialog({ properties: ["openFile", "multiSelections"], filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp", "gif"] }] });
    if (result.canceled) return ok(false);
    await store.addPhotos(complexId, result.filePaths);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("photos:delete", async (_e, id: string) => {
  await store.deletePhoto(id);
  return ok(true);
});
ipcMain.handle("photos:reorder", async (_e, payload) => {
  await store.reorderPhotos(payload.complexId, payload.ids);
  return ok(true);
});
ipcMain.handle("photos:primary", async (_e, id: string) => {
  await store.setPrimary(id);
  return ok(true);
});
ipcMain.handle("match", async (_e, payload) => ok(await store.match(payload.filters, payload.sort)));
ipcMain.handle("briefs:list", async () => ok(await store.briefs()));
ipcMain.handle("briefs:get", async (_e, id: string) => ok(await store.brief(id)));
ipcMain.handle("briefs:save", async (_e, payload) => {
  try {
    return ok(await store.saveBrief(payload));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("briefs:delete", async (_e, id: string) => {
  try {
    await store.deleteBrief(id);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("complexes:verify", async (_e, id: string) => {
  try {
    return ok(await store.markVerified(id));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("sources:add", async (_e, payload) => {
  try {
    return ok(await store.addSource(payload.complexId, payload.url, payload.adapterId));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("sources:delete", async (_e, id: string) => {
  await store.deleteSource(id);
  return ok(true);
});
ipcMain.handle("scrape:check", async (_e, sourceId: string) => {
  try {
    return ok(await checkSource(db, sourceId));
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("scrape:apply", async (_e, payload: { runId: string; complexId: string; pricePerM2Min?: string; apartments?: { number?: string; area?: number; rooms?: number; floor?: number; price?: number }[] }) => {
  try {
    if (payload.pricePerM2Min) await store.updateComplex(payload.complexId, { pricePerM2Min: Number(payload.pricePerM2Min), lastVerifiedAt: new Date().toISOString().slice(0, 10) });
    for (const apartment of payload.apartments ?? []) {
      await store.saveApartment({
        complexId: payload.complexId,
        number: apartment.number ?? "",
        area: apartment.area ?? "",
        rooms: apartment.rooms ?? "",
        floor: apartment.floor ?? "",
        totalPrice: apartment.price ?? "",
        status: "unknown",
        note: "Получено с сайта. Статус доступности страница не подтвердила, поэтому он не отмечен как свободный.",
      });
    }
    await markRunApplied(db, payload.runId);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("pdf", async (_e, payload) => {
  try {
    const result = await dialog.showSaveDialog({ defaultPath: `${payload.title || "offer"}.pdf`, filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (result.canceled || !result.filePath) return ok(false);
    // Photos and floor plans come from the renderer as data URLs. A stored complex photo is only a fallback.
    const hasImages = Array.isArray(payload.images) && payload.images.length > 0;
    const photo = !hasImages && payload.photoId ? await store.photoFile(payload.photoId) : null;
    const bytes = await buildOfferPdf(
      { ...payload, photoPath: photo },
      { regular: fontFile("NotoSans-Regular.ttf"), semibold: fontFile("NotoSans-SemiBold.ttf"), armenian: fontFile("NotoSansArmenian-Regular.ttf") },
    );
    writeFileSync(result.filePath, bytes);
    shell.showItemInFolder(result.filePath);
    return ok(result.filePath);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("backup:export", async () => {
  try {
    sqlite.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    const result = await dialog.showSaveDialog({ defaultPath: "realty-crm.realtybackup", filters: [{ name: "REALTY backup", extensions: ["realtybackup"] }] });
    if (result.canceled || !result.filePath) return ok(false);
    exportBackup(dbFile, photosDir, result.filePath);
    return ok(result.filePath);
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("backup:inspect", async () => {
  try {
    const result = await dialog.showOpenDialog({ properties: ["openFile"], filters: [{ name: "REALTY backup", extensions: ["realtybackup", "zip"] }] });
    if (result.canceled || !result.filePaths[0]) return ok(null);
    return ok({ file: result.filePaths[0], ...(await inspectBackup(result.filePaths[0])) });
  } catch (error) {
    return fail(error);
  }
});
ipcMain.handle("backup:restore", async (_e, file: string) => {
  try {
    sqlite.close();
    restoreBackup(file, dbFile, photosDir);
    app.relaunch();
    app.exit(0);
    return ok(true);
  } catch (error) {
    return fail(error);
  }
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  sqlite.close();
  app.quit();
});
