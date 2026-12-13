/**
 * Basit Oil Store — Electron main process.
 *
 * Dev  (npm run electron:dev): loads http://localhost:3000 served by `next dev`.
 * Prod (installed .exe):       forks the Next.js standalone server (resources/standalone/server.js)
 *                              on a free localhost port with the DB in %APPDATA%.
 */
const { app, BrowserWindow, ipcMain, utilityProcess, shell, Menu, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const http = require("node:http");

const isDev = process.env.ELECTRON_DEV === "1" || !app.isPackaged;

// Own identity on Windows (taskbar grouping, notifications, jump list) instead of "Electron"
app.setName("Basit Oil Store");
if (process.platform === "win32") app.setAppUserModelId("com.basitoilstore.pos");
let mainWindow = null;
let serverProc = null;
let baseUrl = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
app.on("second-instance", () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await new Promise((resolve) => {
      const req = http.get(url + "/api/alerts", (res) => {
        res.resume();
        resolve(res.statusCode < 500);
      });
      req.on("error", () => resolve(false));
      req.setTimeout(3000, () => {
        req.destroy();
        resolve(false);
      });
    });
    if (ok) return;
    await sleep(400);
  }
  throw new Error("Server did not start in time");
}

async function startServer() {
  if (isDev) return "http://localhost:3000";

  // Copied from .next/standalone (see package.json build.extraResources — copied via the parent
  // dir because electron-builder always drops a node_modules folder at the root of a copy source).
  const appDir = path.join(process.resourcesPath, "standalone");
  const dataDir = app.getPath("userData");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbFile = path.join(dataDir, "basit.db").replace(/\\/g, "/");
  // First run on a new computer: start from the shop's product list shipped with the installer.
  // Never overwrites an existing database.
  const initialDb = path.join(process.resourcesPath, "initial-data", "basit.db");
  if (!fs.existsSync(dbFile) && fs.existsSync(initialDb)) fs.copyFileSync(initialDb, dbFile);
  const port = await freePort();
  const log = fs.createWriteStream(path.join(dataDir, "server.log"), { flags: "a" });

  serverProc = utilityProcess.fork(path.join(appDir, "server.js"), [], {
    cwd: appDir,
    stdio: "pipe",
    serviceName: "basit-server",
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      DATABASE_URL: `file:${dbFile}`,
      BASIT_DATA_DIR: dataDir,
      MIGRATIONS_DIR: path.join(process.resourcesPath, "migrations"),
    },
  });
  serverProc.stdout?.on("data", (d) => log.write(d));
  serverProc.stderr?.on("data", (d) => log.write(d));
  serverProc.on("exit", (code) => {
    log.write(`\n[server exited with code ${code}]\n`);
    serverProc = null;
  });

  const url = `http://127.0.0.1:${port}`;
  await waitForServer(url);
  return url;
}

// ---------------------------------------------------------------------------
// Splash screen: shop logo while the server starts and the first page loads
// ---------------------------------------------------------------------------
const APP_ICON = path.join(__dirname, "icon.png");
const SPLASH_MIN_MS = 1800;
let splash = null;
let splashShownAt = 0;

function showSplash() {
  splash = new BrowserWindow({
    width: 520,
    height: 400,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    show: false,
    backgroundColor: "#ffffff",
    icon: APP_ICON,
    title: "Basit Oil Store",
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  splash.once("ready-to-show", () => {
    splash.show();
    splashShownAt = Date.now();
  });
  splash.loadFile(path.join(__dirname, "splash.html"));
  splash.on("closed", () => (splash = null));
}

function closeSplash(then) {
  const wait = Math.max(0, SPLASH_MIN_MS - (Date.now() - splashShownAt));
  setTimeout(() => {
    then();
    if (splash && !splash.isDestroyed()) splash.close();
  }, wait);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: "Basit Oil Store",
    icon: APP_ICON,
    backgroundColor: "#f8fafc",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  // maximize() would show the window immediately on Windows, so do it when the page is ready
  mainWindow.once("ready-to-show", () =>
    closeSplash(() => {
      mainWindow.maximize();
      mainWindow.show();
    }),
  );
  mainWindow.loadURL(baseUrl);

  // No app menu → add the usual keys ourselves: F5 / Ctrl+R reload the page, Ctrl+Shift+I dev tools (dev only)
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const key = input.key.toLowerCase();
    if (input.key === "F5" || (input.control && key === "r")) {
      event.preventDefault();
      mainWindow.webContents.reloadIgnoringCache();
    } else if (isDev && input.control && input.shift && key === "i") {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    }
  });

  // PDFs open in an in-app window; external sites open in the default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(baseUrl)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 900, height: 1000 } };
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.on("closed", () => (mainWindow = null));
}

// ---------------------------------------------------------------------------
// Silent printing
// ---------------------------------------------------------------------------
const mmToPx = (mm) => Math.round((mm * 96) / 25.4);

ipcMain.handle("basit:print", async (_e, job) => {
  if (!job?.url?.startsWith(baseUrl)) return { ok: false, error: "Invalid print URL" };
  const win = new BrowserWindow({
    show: false,
    width: Math.max(mmToPx(job.widthMm || 80), 200),
    height: 1200,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  try {
    await win.loadURL(job.url);
    const start = Date.now();
    while (!(await win.webContents.executeJavaScript("window.__PRINT_READY === true"))) {
      if (Date.now() - start > 15_000) throw new Error("Print page did not render in time");
      await sleep(100);
    }
    let heightMicrons;
    if (job.heightMm) {
      heightMicrons = Math.round(job.heightMm * 1000);
    } else {
      // Roll paper: page height = rendered content height (+ small feed margin)
      const px = await win.webContents.executeJavaScript("Math.ceil(document.documentElement.scrollHeight)");
      heightMicrons = Math.max(Math.ceil((px * 25400) / 96) + 3000, 30000);
    }
    await new Promise((resolve, reject) => {
      win.webContents.print(
        {
          silent: job.silent !== false,
          printBackground: true,
          deviceName: job.printer || undefined,
          copies: job.copies || 1,
          margins: { marginType: "none" },
          pageSize: { width: Math.round((job.widthMm || 80) * 1000), height: heightMicrons },
        },
        (success, reason) => (success ? resolve() : reject(new Error(reason || "Print failed"))),
      );
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    setTimeout(() => !win.isDestroyed() && win.destroy(), 1000);
  }
});

ipcMain.handle("basit:printers", async () => {
  const wc = mainWindow?.webContents;
  if (!wc) return [];
  const printers = await wc.getPrintersAsync();
  return printers.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
});

// ---------------------------------------------------------------------------

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  showSplash();
  try {
    baseUrl = await startServer();
    createWindow();
  } catch (e) {
    if (splash && !splash.isDestroyed()) splash.destroy();
    dialog.showErrorBox("Basit Oil Store", `Failed to start: ${e.message}\n\nSee server.log in ${app.getPath("userData")}`);
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());
// On close: take the day's backup first (max 15s), then stop the server.
let closingBackupDone = false;
app.on("before-quit", (e) => {
  if (!closingBackupDone && baseUrl) {
    e.preventDefault();
    closingBackupDone = true;
    const finish = () => app.quit();
    const timer = setTimeout(finish, 15000);
    fetch(`${baseUrl}/api/backup?reason=close`, { method: "POST" })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        finish();
      });
    return;
  }
  if (serverProc) serverProc.kill();
});
