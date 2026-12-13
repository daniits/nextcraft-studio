const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('martAPI', {
  searchProduct: (query) => ipcRenderer.invoke('products:search', query),
  listProducts: (query) => ipcRenderer.invoke('products:list', query),
  addProduct: (payload) => ipcRenderer.invoke('products:add', payload),
  completeSale: (payload) => ipcRenderer.invoke('sales:complete', payload),
  listSales: (filters) => ipcRenderer.invoke('sales:list', filters),
  getSaleItems: (saleId) => ipcRenderer.invoke('sales:items', saleId),
  getSaleProfit: (saleId) => ipcRenderer.invoke('sales:profit', saleId),
  getDashboardSnapshot: () => ipcRenderer.invoke('app:snapshot'),
  onBarcodeScanned: (callback) => {
    const listener = (_, barcode) => callback(barcode);
    ipcRenderer.on('scanner:barcode', listener);

    return () => {
      ipcRenderer.removeListener('scanner:barcode', listener);
    };
  },
});