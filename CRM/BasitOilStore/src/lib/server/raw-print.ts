import "server-only";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dataDir } from "./paths";

/**
 * Sends bytes to a Windows printer with datatype RAW (winspool OpenPrinter/WritePrinter),
 * bypassing the driver's rendering. Works with "Generic / Text Only" and any ESC/POS printer.
 * Implemented via PowerShell + P/Invoke so no native Node module is needed.
 */
const SCRIPT = String.raw`
param([string]$Printer, [string]$DataFile, [string]$DocName)
$ErrorActionPreference = 'Stop'
if (-not ("BasitRawPrint" -as [type])) {
Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class BasitRawPrint {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool OpenPrinter(string name, out IntPtr h, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool WritePrinter(IntPtr h, byte[] buf, int count, out int written);
  public static void Send(string printer, byte[] data, string docName) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new Win32Exception(Marshal.GetLastWin32Error(), "Cannot open printer '" + printer + "'");
    try {
      DOCINFO di = new DOCINFO(); di.pDocName = docName; di.pDataType = "RAW";
      if (StartDocPrinter(h, 1, di) == 0) throw new Win32Exception(Marshal.GetLastWin32Error(), "StartDocPrinter failed");
      try {
        StartPagePrinter(h);
        int written;
        if (!WritePrinter(h, data, data.Length, out written) || written != data.Length) throw new Win32Exception(Marshal.GetLastWin32Error(), "WritePrinter failed");
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
"@
}
if (-not $Printer) { $Printer = (Get-CimInstance Win32_Printer -Filter "Default=True").Name }
if (-not $Printer) { throw "No default printer is set in Windows" }
$p = Get-CimInstance Win32_Printer -Filter ("Name='" + $Printer.Replace("'", "''") + "'")
if (-not $p) { throw "Printer '$Printer' not found" }
if ($p.WorkOffline) { throw "Printer '$Printer' is set to 'Use Printer Offline' in Windows" }
[BasitRawPrint]::Send($Printer, [IO.File]::ReadAllBytes($DataFile), $DocName)
Write-Output "OK:$Printer"
`;

function scriptPath() {
  const file = path.join(dataDir("scripts"), "raw-print.ps1");
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== SCRIPT) fs.writeFileSync(file, SCRIPT, "utf8");
  return file;
}

/** Returns the printer name actually used. */
export function rawPrint(data: Buffer, printer: string | undefined, docName: string): Promise<string> {
  if (process.platform !== "win32") return Promise.reject(new Error("RAW printing is only supported on Windows"));
  const tmp = path.join(os.tmpdir(), `basit-print-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
  fs.writeFileSync(tmp, data);
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scriptPath(), "-Printer", printer ?? "", "-DataFile", tmp, "-DocName", docName],
      { windowsHide: true, timeout: 30_000 },
      (err, stdout, stderr) => {
        fs.rm(tmp, { force: true }, () => {});
        const ok = /OK:(.+)/.exec(stdout);
        if (ok) return resolve(ok[1].trim());
        const msg = (stderr || err?.message || "Print failed").split(/\r?\n/).find((l) => l.trim() && !l.startsWith("At ") && !l.startsWith("+")) ?? "Print failed";
        reject(new Error(msg.replace(/^.*Exception calling "Send".*?: "?/, "").replace(/"$/, "").trim()));
      },
    );
  });
}

export function listPrinters(): Promise<{ name: string; isDefault: boolean }[]> {
  if (process.platform !== "win32") return Promise.resolve([]);
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Printer | Select-Object Name, Default | ConvertTo-Json -Compress"],
      { windowsHide: true, timeout: 20_000 },
      (_err, stdout) => {
        try {
          const j = JSON.parse(stdout || "[]");
          resolve((Array.isArray(j) ? j : [j]).map((p: { Name: string; Default: boolean }) => ({ name: p.Name, isDefault: !!p.Default })));
        } catch {
          resolve([]);
        }
      },
    );
  });
}
