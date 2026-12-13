const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const Database = require('better-sqlite3');

const isDev = !app.isPackaged;
const configuredPrinterName = process.env.POS_PRINTER_NAME || '';
const martName = process.env.POS_STORE_NAME || 'Ahmad Mart';
const virtualPrinterPatterns = [
  /microsoft print to pdf/i,
  /onenote/i,
  /anydesk/i,
  /fax/i,
  /pdf/i,
  /xps/i,
];
const receiptPrinterPatterns = [/xprinter/i, /xp[-\s]?80/i, /pos[-\s]?80/i, /thermal/i, /receipt/i];

let mainWindow;
let db;

const scanState = {
  buffer: '',
  lastEventAt: 0,
  timeoutId: null,
};

function getDatabasePath() {
  return path.join(app.getPath('userData'), 'mart.db');
}

function initDatabase() {
  const databasePath = getDatabasePath();
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });

  db = new Database(databasePath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      barcode TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sale_price REAL NOT NULL CHECK (sale_price >= 0),
      purchase_price REAL NOT NULL CHECK (purchase_price >= 0),
      stock_qty REAL NOT NULL DEFAULT 0 CHECK (stock_qty >= 0)
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      total REAL NOT NULL,
      discount REAL NOT NULL DEFAULT 0,
      net REAL NOT NULL,
      timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      barcode TEXT NOT NULL,
      name TEXT NOT NULL,
      qty REAL NOT NULL,
      sale_price REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    CREATE INDEX IF NOT EXISTS idx_sales_timestamp ON sales(timestamp);
    CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);
  `);

  const existingProducts = db.prepare('SELECT COUNT(*) AS count FROM products').get();

  if (existingProducts.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (barcode, name, sale_price, purchase_price, stock_qty)
      VALUES (@barcode, @name, @sale_price, @purchase_price, @stock_qty)
    `);

    const seedProducts = [
      { barcode: '6291041500213', name: 'Sunflower Oil 1L', sale_price: 2700, purchase_price: 2300, stock_qty: 42 },
      { barcode: '6291100304520', name: 'Basmati Rice 5Kg', sale_price: 12400, purchase_price: 10950, stock_qty: 18 },
      { barcode: '6294015501008', name: 'Black Tea 500g', sale_price: 3150, purchase_price: 2600, stock_qty: 30 },
      { barcode: '6297000001127', name: 'Laundry Powder 3Kg', sale_price: 7900, purchase_price: 7050, stock_qty: 12 },
      { barcode: '6292222200345', name: 'Biscuits Family Pack', sale_price: 1500, purchase_price: 1200, stock_qty: 55 },
    ];

    const seedTransaction = db.transaction((products) => {
      for (const product of products) {
        insertProduct.run(product);
      }
    });

    seedTransaction(seedProducts);
  }
}

function canReachDevServer(host, port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let settled = false;

    const done = (reachable) => {
      if (settled) {
        return;
      }

      settled = true;
      socket.destroy();
      resolve(reachable);
    };

    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(timeoutMs, () => done(false));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1280,
    minHeight: 760,
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const distIndexPath = path.join(__dirname, 'dist', 'index.html');

  if (isDev) {
    canReachDevServer('127.0.0.1', 5173).then((reachable) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }

      if (reachable) {
        mainWindow.loadURL('http://127.0.0.1:5173');
        return;
      }

      if (fs.existsSync(distIndexPath)) {
        mainWindow.loadFile(distIndexPath);
      }
    });
  } else {
    mainWindow.loadFile(distIndexPath);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  attachScannerListener(mainWindow);
}

function normalizeSearchTerm(term) {
  return String(term || '').trim();
}

function searchProduct(term) {
  const query = normalizeSearchTerm(term);

  if (!query) {
    return [];
  }

  const exactMatch = db
    .prepare(
      `SELECT barcode, name, sale_price, purchase_price, stock_qty
       FROM products
       WHERE barcode = ?
       LIMIT 1`
    )
    .get(query);

  if (exactMatch) {
    return [exactMatch];
  }

  return db
    .prepare(
      `SELECT barcode, name, sale_price, purchase_price, stock_qty
       FROM products
       WHERE name LIKE ? OR barcode LIKE ?
       ORDER BY name ASC
       LIMIT 20`
    )
    .all(`%${query}%`, `%${query}%`);
}

function listProducts(term = '') {
  const query = normalizeSearchTerm(term);

  if (!query) {
    return db
      .prepare(
        `SELECT barcode, name, sale_price, purchase_price, stock_qty
         FROM products
         ORDER BY name ASC`
      )
      .all();
  }

  return db
    .prepare(
      `SELECT barcode, name, sale_price, purchase_price, stock_qty
       FROM products
       WHERE name LIKE ? OR barcode LIKE ?
       ORDER BY name ASC`
    )
    .all(`%${query}%`, `%${query}%`);
}

function addProduct(payload) {
  const barcode = normalizeSearchTerm(payload?.barcode);
  const name = normalizeSearchTerm(payload?.name);
  const salePrice = Number(payload?.sale_price);
  const purchasePrice = Number(payload?.purchase_price);
  const stockQty = Number(payload?.stock_qty);

  if (!barcode) {
    throw new Error('Barcode is required.');
  }

  if (!name) {
    throw new Error('Product name is required.');
  }

  if (!Number.isFinite(salePrice) || salePrice < 0) {
    throw new Error('Sale price must be a non-negative number.');
  }

  if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
    throw new Error('Purchase price must be a non-negative number.');
  }

  if (!Number.isFinite(stockQty) || stockQty < 0) {
    throw new Error('Stock quantity must be a non-negative number.');
  }

  const insertProduct = db.prepare(`
    INSERT INTO products (barcode, name, sale_price, purchase_price, stock_qty)
    VALUES (@barcode, @name, @sale_price, @purchase_price, @stock_qty)
  `);

  try {
    insertProduct.run({
      barcode,
      name,
      sale_price: salePrice,
      purchase_price: purchasePrice,
      stock_qty: stockQty,
    });
  } catch (error) {
    if (error && typeof error.message === 'string' && error.message.includes('UNIQUE constraint failed')) {
      throw new Error(`Product with barcode ${barcode} already exists.`);
    }

    throw error;
  }

  return db
    .prepare(
      `SELECT barcode, name, sale_price, purchase_price, stock_qty
       FROM products
       WHERE barcode = ?
       LIMIT 1`
    )
    .get(barcode);
}

function currency(value) {
  return Number(value || 0).toFixed(0);
}

function normalizePrinterValue(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

async function listInstalledPrinters() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return [];
  }

  return mainWindow.webContents.getPrintersAsync();
}

function findPrinterMatch(printers, requestedName) {
  const normalizedRequestedName = normalizePrinterValue(requestedName);

  if (!normalizedRequestedName) {
    return null;
  }

  const getPrinterLabels = (printer) =>
    [printer.name, printer.displayName, printer.description].map((value) => normalizePrinterValue(value));

  const exactMatch = printers.find((printer) => getPrinterLabels(printer).includes(normalizedRequestedName));

  if (exactMatch) {
    return exactMatch;
  }

  return printers.find((printer) =>
    getPrinterLabels(printer).some((value) => value && value.includes(normalizedRequestedName))
  );
}

function getPrinterLabels(printer) {
  return [printer.name, printer.displayName, printer.description].map((value) => String(value || '').trim());
}

function isVirtualPrinter(printer) {
  return getPrinterLabels(printer).some((label) => virtualPrinterPatterns.some((pattern) => pattern.test(label)));
}

function getReceiptPrinterScore(printer) {
  const labels = getPrinterLabels(printer);
  let score = 0;

  if (!isVirtualPrinter(printer)) {
    score += 100;
  }

  if (printer.isDefault) {
    score += 10;
  }

  for (const label of labels) {
    for (const pattern of receiptPrinterPatterns) {
      if (pattern.test(label)) {
        score += 40;
      }
    }
  }

  return score;
}

function pickBestFallbackPrinter(printers) {
  return [...printers]
    .sort((left, right) => getReceiptPrinterScore(right) - getReceiptPrinterScore(left))
    .find((printer) => Boolean(printer?.name));
}

async function resolveReceiptPrinter() {
  const printers = await listInstalledPrinters();

  if (printers.length === 0) {
    return {
      printerName: '',
      reason: 'No Windows printers were detected. Check that the receipt printer is installed and online.',
    };
  }

  const matchedPrinter = findPrinterMatch(printers, configuredPrinterName);
  const fallbackPrinter = pickBestFallbackPrinter(printers);
  const selectedPrinter = matchedPrinter || fallbackPrinter;

  if (!selectedPrinter?.name) {
    return {
      printerName: '',
      reason: 'A printer is installed, but Electron could not resolve a usable device name.',
    };
  }

  if (matchedPrinter) {
    return {
      printerName: matchedPrinter.name,
      reason: '',
    };
  }

  if (!configuredPrinterName) {
    return {
      printerName: selectedPrinter.name,
      reason: '',
    };
  }

  return {
    printerName: selectedPrinter.name,
    reason: `Configured printer "${configuredPrinterName}" was not found. Receipt was sent to "${selectedPrinter.displayName || selectedPrinter.name}" instead.`,
  };
}

// One-time migration: replace Microsoft IPP Class Driver with Generic/Text Only
// so that winspool RAW jobs actually reach the USB port.
let printerDriverReady = false;

async function ensureRawPrinterDriver(printerName) {
  if (printerDriverReady) {
    return { ok: true };
  }

  const safe = printerName.replace(/'/g, "''");
  const psScript = `
$ErrorActionPreference = 'Stop'
try {
  $p = Get-Printer -Name '${safe}' -ErrorAction SilentlyContinue
  if ($null -eq $p) { Write-Output 'ok:notfound'; exit }
  if ($p.DriverName -notmatch 'IPP') { Write-Output 'ok:driver-ok'; exit }
  $port = $p.PortName
  if (-not (Get-PrinterDriver -Name "Generic / Text Only" -ErrorAction SilentlyContinue)) {
    Add-PrinterDriver -Name "Generic / Text Only"
  }
  Remove-Printer -Name '${safe}'
  Add-Printer -Name '${safe}' -DriverName "Generic / Text Only" -PortName $port
  Write-Output 'ok:migrated'
} catch {
  Write-Output "error:$($_.Exception.Message)"
}
`;

  const tmpPs = path.join(os.tmpdir(), 'amart-driver-setup.ps1');

  return new Promise((resolve) => {
    fs.writeFileSync(tmpPs, psScript, 'utf8');
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPs],
      { windowsHide: true },
      (error, stdout) => {
        fs.rmSync(tmpPs, { force: true });
        const out = String(stdout || '').trim();
        if (error || out.startsWith('error:')) {
          console.error('Printer driver setup failed:', error?.message || out);
          resolve({ ok: false, reason: out.replace(/^error:/, '') || error?.message });
        } else {
          console.log('Printer driver setup:', out);
          printerDriverReady = true;
          resolve({ ok: true });
        }
      }
    );
  });
}

// PowerShell script that uses winspool.drv P/Invoke to send raw bytes directly
// to the Windows print spooler — no SMB sharing required.
const WINSPOOL_PS_TYPE = String.raw`
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class WinspoolRaw {
    [DllImport("winspool.drv", CharSet=CharSet.Auto, SetLastError=true)]
    public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", CharSet=CharSet.Auto, SetLastError=true)]
    public static extern int StartDocPrinter(IntPtr hPrinter, int Level, ref DOCINFO pDocInfo);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int dwWritten);
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Auto)]
    public struct DOCINFO {
        [MarshalAs(UnmanagedType.LPTStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPTStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPTStr)] public string pDataType;
    }
}
"@
`;

function buildWinspoolScript(printerName, binPath) {
  const safeName = printerName.replace(/'/g, "''");
  const safePath = binPath.replace(/\\/g, '\\\\').replace(/'/g, "''");
  return `
${WINSPOOL_PS_TYPE}
$printerName = '${safeName}'
$bytes = [System.IO.File]::ReadAllBytes('${safePath}')
$hPrinter = [IntPtr]::Zero
if (-not [WinspoolRaw]::OpenPrinter($printerName, [ref]$hPrinter, [IntPtr]::Zero)) {
  throw "OpenPrinter failed for: $printerName"
}
$docInfo = New-Object WinspoolRaw+DOCINFO
$docInfo.pDocName = 'Receipt'
$docInfo.pOutputFile = $null
$docInfo.pDataType = 'RAW'
$jobId = [WinspoolRaw]::StartDocPrinter($hPrinter, 1, [ref]$docInfo)
if ($jobId -le 0) { [WinspoolRaw]::ClosePrinter($hPrinter); throw "StartDocPrinter failed" }
[WinspoolRaw]::StartPagePrinter($hPrinter) | Out-Null
$written = 0
[WinspoolRaw]::WritePrinter($hPrinter, $bytes, $bytes.Length, [ref]$written) | Out-Null
[WinspoolRaw]::EndPagePrinter($hPrinter) | Out-Null
[WinspoolRaw]::EndDocPrinter($hPrinter) | Out-Null
[WinspoolRaw]::ClosePrinter($hPrinter) | Out-Null
Write-Output "ok:$written"
`;
}

function buildEscPosBuffer(saleRecord, soldItems, openDrawer) {
  const bytes = [];
  const push = (...b) => bytes.push(...b);
  const text = (str) => {
    for (const ch of String(str || '')) {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  };
  const lf = () => push(0x0a);
  const line = (str = '') => { text(str); lf(); };
  const cols = 42;
  const sep = () => line('-'.repeat(cols));
  const rpad = (l, r, w) => l + ' '.repeat(Math.max(1, w - l.length - r.length)) + r;

  push(0x1b, 0x40);           // ESC @ — initialize
  push(0x1b, 0x61, 0x01);     // center align
  push(0x1b, 0x45, 0x01);     // bold on
  line(martName);
  push(0x1b, 0x45, 0x00);     // bold off
  line(`Sale #${saleRecord.id}`);
  line(new Date(saleRecord.timestamp).toLocaleString());
  push(0x1b, 0x61, 0x00);     // left align
  sep();

  for (const item of soldItems) {
    const name = String(item.name || '').slice(0, cols - 10);
    const total = currency(item.lineTotal);
    line(rpad(name, total, cols));
    line(`  ${item.qty} x ${currency(item.sale_price)}`);
  }

  sep();
  push(0x1b, 0x61, 0x02);     // right align
  line(`Gross: ${currency(saleRecord.total)}`);
  line(`Discount: ${currency(saleRecord.discount)}`);
  push(0x1b, 0x45, 0x01);     // bold on
  line(`Net: ${currency(saleRecord.net)}`);
  push(0x1b, 0x45, 0x00);     // bold off
  push(0x1b, 0x61, 0x01);     // center align
  lf();
  line('Thank you for shopping with us');
  lf(); lf(); lf();
  push(0x1d, 0x56, 0x00);     // GS V 0 — full cut

  if (openDrawer) {
    push(0x1b, 0x70, 0x00, 0x19, 0xfa); // ESC p — kick cash drawer pin 2
  }

  return Buffer.from(bytes);
}

async function printReceipt(saleRecord, soldItems, openDrawer) {
  const printerSelection = await resolveReceiptPrinter();

  if (!printerSelection.printerName) {
    return { printed: false, printerName: '', reason: printerSelection.reason };
  }

  await ensureRawPrinterDriver(printerSelection.printerName);

  const receiptBuf = buildEscPosBuffer(saleRecord, soldItems, openDrawer);
  const tmpBin = path.join(os.tmpdir(), `amart-receipt-${saleRecord.id}-${Date.now()}.bin`);
  const tmpPs  = path.join(os.tmpdir(), `amart-receipt-${saleRecord.id}-${Date.now()}.ps1`);

  try {
    fs.writeFileSync(tmpBin, receiptBuf);
    fs.writeFileSync(tmpPs, buildWinspoolScript(printerSelection.printerName, tmpBin), 'utf8');

    await new Promise((resolve, reject) => {
      execFile(
        'powershell',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPs],
        { windowsHide: true },
        (error, stdout, stderr) => {
          if (error) {
            reject(new Error(stderr?.trim() || error.message));
          } else if (!String(stdout).includes('ok:')) {
            reject(new Error(`Winspool script returned unexpected output: ${stdout}`));
          } else {
            resolve();
          }
        }
      );
    });

    return { printed: true, printerName: printerSelection.printerName, reason: printerSelection.reason };
  } catch (error) {
    console.error('Receipt printing failed:', error);
    return { printed: false, printerName: printerSelection.printerName, reason: `Receipt printing failed: ${error.message}` };
  } finally {
    fs.rmSync(tmpBin, { force: true });
    fs.rmSync(tmpPs,  { force: true });
  }
}

function buildSaleTransaction() {
  const insertSale = db.prepare(`
    INSERT INTO sales (total, discount, net, timestamp)
    VALUES (?, ?, ?, ?)
  `);

  const insertSaleItem = db.prepare(`
    INSERT INTO sale_items (sale_id, barcode, name, qty, sale_price, line_total)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const updateStock = db.prepare(`
    UPDATE products
    SET stock_qty = stock_qty - @qty
    WHERE barcode = @barcode AND stock_qty >= @qty
  `);

  const getProduct = db.prepare(`
    SELECT barcode, name, sale_price, purchase_price, stock_qty
    FROM products
    WHERE barcode = ?
  `);

  return db.transaction((payload) => {
    const cart = Array.isArray(payload.cart) ? payload.cart : [];
    const discount = Number(payload.discount || 0);

    if (cart.length === 0) {
      throw new Error('Cart is empty.');
    }

    const normalizedItems = cart.map((item) => {
      const qty = Number(item.qty || 0);

      if (qty <= 0) {
        throw new Error(`Invalid quantity for ${item.name || item.barcode}.`);
      }

      const product = getProduct.get(item.barcode);

      if (!product) {
        throw new Error(`Product not found: ${item.barcode}`);
      }

      if (product.stock_qty < qty) {
        throw new Error(`Insufficient stock for ${product.name}. Available: ${product.stock_qty}`);
      }

      return {
        barcode: product.barcode,
        name: product.name,
        qty,
        sale_price: Number(product.sale_price),
        lineTotal: Number(product.sale_price) * qty,
      };
    });

    const total = normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0);
    const net = Math.max(total - discount, 0);
    const timestamp = new Date().toISOString();
    const result = insertSale.run(total, discount, net, timestamp);

    for (const item of normalizedItems) {
      const updateResult = updateStock.run({ barcode: item.barcode, qty: item.qty });

      if (updateResult.changes !== 1) {
        throw new Error(`Stock update failed for ${item.name}.`);
      }

      insertSaleItem.run(result.lastInsertRowid, item.barcode, item.name, item.qty, item.sale_price, item.lineTotal);
    }

    return {
      sale: {
        id: result.lastInsertRowid,
        total,
        discount,
        net,
        timestamp,
      },
      items: normalizedItems,
    };
  });
}

function getDashboardSnapshot() {
  const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
  const stockValue = db
    .prepare('SELECT COALESCE(SUM(stock_qty * purchase_price), 0) AS value FROM products')
    .get().value;
  const todaySales = db
    .prepare(
      `SELECT COALESCE(SUM(net), 0) AS total
       FROM sales
       WHERE DATE(timestamp) = DATE('now', 'localtime')`
    )
    .get().total;
  const lowStock = db
    .prepare(
      `SELECT barcode, name, stock_qty
       FROM products
       WHERE stock_qty <= 5
       ORDER BY stock_qty ASC, name ASC
       LIMIT 8`
    )
    .all();

  return {
    productCount,
    stockValue,
    todaySales,
    lowStock,
  };
}

function listSales(filters = {}) {
  const fromDate = normalizeSearchTerm(filters.fromDate);
  const toDate = normalizeSearchTerm(filters.toDate);

  if (fromDate && toDate) {
    return db
      .prepare(
        `SELECT id, total, discount, net, timestamp
         FROM sales
         WHERE DATE(timestamp) BETWEEN DATE(?) AND DATE(?)
         ORDER BY timestamp DESC`
      )
      .all(fromDate, toDate);
  }

  if (fromDate) {
    return db
      .prepare(
        `SELECT id, total, discount, net, timestamp
         FROM sales
         WHERE DATE(timestamp) >= DATE(?)
         ORDER BY timestamp DESC`
      )
      .all(fromDate);
  }

  if (toDate) {
    return db
      .prepare(
        `SELECT id, total, discount, net, timestamp
         FROM sales
         WHERE DATE(timestamp) <= DATE(?)
         ORDER BY timestamp DESC`
      )
      .all(toDate);
  }

  return db
    .prepare(
      `SELECT id, total, discount, net, timestamp
       FROM sales
       ORDER BY timestamp DESC
       LIMIT 300`
    )
    .all();
}

function getSaleItems(saleId) {
  return db
    .prepare(
      `SELECT barcode, name, qty, sale_price, line_total
       FROM sale_items
       WHERE sale_id = ?
       ORDER BY id ASC`
    )
    .all(saleId);
}

function calculateSaleProfit(saleId) {
  const items = db
    .prepare(
      `SELECT si.qty, si.sale_price, p.purchase_price
       FROM sale_items si
       JOIN products p ON si.barcode = p.barcode
       WHERE si.sale_id = ?`
    )
    .all(saleId);

  const profit = items.reduce((total, item) => {
    const itemProfit = (Number(item.sale_price) - Number(item.purchase_price)) * Number(item.qty);
    return total + itemProfit;
  }, 0);

  return profit;
}

function flushScannerBuffer(win) {
  const code = scanState.buffer.trim();
  scanState.buffer = '';
  scanState.lastEventAt = 0;

  if (scanState.timeoutId) {
    clearTimeout(scanState.timeoutId);
    scanState.timeoutId = null;
  }

  if (code.length >= 4 && win && !win.isDestroyed()) {
    win.webContents.send('scanner:barcode', code);
  }
}

function attachScannerListener(win) {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') {
      return;
    }

    const now = Date.now();
    const elapsed = now - scanState.lastEventAt;

    if (elapsed > 60) {
      scanState.buffer = '';
    }

    scanState.lastEventAt = now;

    if (input.key === 'Enter') {
      if (scanState.buffer) {
        event.preventDefault();
        flushScannerBuffer(win);
      }
      return;
    }

    if (input.key === 'Backspace') {
      scanState.buffer = scanState.buffer.slice(0, -1);
      return;
    }

    if (input.key.length === 1 && !input.control && !input.alt && !input.meta) {
      scanState.buffer += input.key;

      if (scanState.timeoutId) {
        clearTimeout(scanState.timeoutId);
      }

      scanState.timeoutId = setTimeout(() => {
        flushScannerBuffer(win);
      }, 120);
    }
  });
}

let completeSaleTransaction;

ipcMain.handle('products:search', (_, term) => searchProduct(term));
ipcMain.handle('products:list', (_, term) => listProducts(term));
ipcMain.handle('products:add', (_, payload) => addProduct(payload));
ipcMain.handle('app:snapshot', () => getDashboardSnapshot());
ipcMain.handle('sales:list', (_, filters) => listSales(filters || {}));
ipcMain.handle('sales:items', (_, saleId) => getSaleItems(saleId));
ipcMain.handle('sales:profit', (_, saleId) => calculateSaleProfit(saleId));
ipcMain.handle('sales:complete', async (_, payload) => {
  if (!completeSaleTransaction) {
    throw new Error('Sale transaction engine is not initialized.');
  }

  const result = completeSaleTransaction(payload || {});
  const receiptStatus = await printReceipt(result.sale, result.items, Boolean(payload?.openDrawer));

  return {
    ...result,
    receiptStatus,
    drawerStatus: { opened: Boolean(payload?.openDrawer) && receiptStatus.printed },
  };
});

app.whenReady().then(() => {
  initDatabase();
  completeSaleTransaction = buildSaleTransaction();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (db) {
    db.close();
  }
});