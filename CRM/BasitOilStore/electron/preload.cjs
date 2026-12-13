const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("basit", {
  isDesktop: true,
  /** { url, printer?, widthMm, heightMm?, silent?, copies? } -> { ok, error? } */
  print: (job) => ipcRenderer.invoke("basit:print", job),
  listPrinters: () => ipcRenderer.invoke("basit:printers"),
});
