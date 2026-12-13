import { useEffect, useMemo, useState } from 'react';

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function buildSaleStatusMessage(result) {
  const parts = [`Sale #${result.sale.id} saved.`];

  if (result.receiptStatus?.printed) {
    parts.push('Receipt printed.');
  } else if (result.receiptStatus?.reason) {
    parts.push(`Receipt not printed. ${result.receiptStatus.reason}`);
  }

  if (result.drawerStatus?.reason) {
    parts.push(result.drawerStatus.reason);
  }

  return parts.join(' ');
}

function App() {
  const [searchTerm, setSearchTerm] = useState('');
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [snapshot, setSnapshot] = useState({
    productCount: 0,
    stockValue: 0,
    todaySales: 0,
    lowStock: [],
  });
  const [status, setStatus] = useState('Ready for scan.');
  const [scannerFeed, setScannerFeed] = useState('');
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [openDrawer, setOpenDrawer] = useState(true);
  const [newProduct, setNewProduct] = useState({
    barcode: '',
    name: '',
    sale_price: '',
    purchase_price: '',
    stock_qty: '',
  });
  const [activeTab, setActiveTab] = useState('checkout');
  const [allProducts, setAllProducts] = useState([]);
  const [productFilter, setProductFilter] = useState('');
  const [sales, setSales] = useState([]);
  const [salesFilter, setSalesFilter] = useState({
    fromDate: '',
    toDate: '',
  });
  const [expandedSaleId, setExpandedSaleId] = useState(null);
  const [saleItemsMap, setSaleItemsMap] = useState({});
  const [saleProfitMap, setSaleProfitMap] = useState({});

  const grossTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.sale_price * item.qty, 0),
    [cart]
  );
  const netTotal = Math.max(grossTotal - Number(discount || 0), 0);
  const totalUnitsInStock = useMemo(
    () => allProducts.reduce((sum, item) => sum + Number(item.stock_qty || 0), 0),
    [allProducts]
  );
  const lowStockCount = useMemo(
    () => allProducts.filter((item) => Number(item.stock_qty) <= 5).length,
    [allProducts]
  );
  const salesNetTotal = useMemo(
    () => sales.reduce((sum, sale) => sum + Number(sale.net || 0), 0),
    [sales]
  );

  async function refreshSnapshot() {
    const dashboard = await window.martAPI.getDashboardSnapshot();
    setSnapshot(dashboard);
  }

  async function loadAllProducts(term = productFilter) {
    const list = await window.martAPI.listProducts(term);
    setAllProducts(list);
    return list;
  }

  async function loadSales(filters = salesFilter) {
    const rows = await window.martAPI.listSales(filters);
    setSales(rows);
    return rows;
  }

  useEffect(() => {
    refreshSnapshot().catch((error) => {
      setStatus(error.message || 'Failed to load dashboard.');
    });
  }, []);

  useEffect(() => {
    if (activeTab !== 'products') {
      return;
    }

    loadAllProducts().catch((error) => {
      setStatus(error.message || 'Failed to load product list.');
    });
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'sales') {
      return;
    }

    loadSales().catch((error) => {
      setStatus(error.message || 'Failed to load sales history.');
    });
  }, [activeTab]);

  useEffect(() => {
    const unsubscribe = window.martAPI.onBarcodeScanned(async (barcode) => {
      setScannerFeed(barcode);
      setStatus(`Scanned ${barcode}`);

      try {
        const results = await window.martAPI.searchProduct(barcode);

        if (results.length === 0) {
          setStatus(`No product found for ${barcode}`);
          return;
        }

        addToCart(results[0]);
      } catch (error) {
        setStatus(error.message || 'Scan lookup failed.');
      }
    });

    return unsubscribe;
  }, []);

  async function handleSearch(event) {
    event.preventDefault();

    try {
      const results = await window.martAPI.searchProduct(searchTerm);
      setProducts(results);
      setStatus(results.length ? `Found ${results.length} item(s).` : 'No matching products.');
    } catch (error) {
      setStatus(error.message || 'Product search failed.');
    }
  }

  function addToCart(product) {
    setCart((currentCart) => {
      const existingItem = currentCart.find((item) => item.barcode === product.barcode);

      if (existingItem) {
        return currentCart.map((item) =>
          item.barcode === product.barcode
            ? { ...item, qty: Math.min(item.qty + 1, Math.max(1, product.stock_qty)) }
            : item
        );
      }

      return [
        {
          ...product,
          qty: 1,
        },
        ...currentCart,
      ];
    });

    setStatus(`${product.name} added to cart.`);
  }

  function updateQty(barcode, nextQty) {
    const qty = Number(nextQty || 0);

    if (qty <= 0) {
      setCart((currentCart) => currentCart.filter((item) => item.barcode !== barcode));
      return;
    }

    setCart((currentCart) =>
      currentCart.map((item) =>
        item.barcode === barcode
          ? { ...item, qty: Math.min(qty, Math.max(1, item.stock_qty)) }
          : item
      )
    );
  }

  async function completeSale() {
    if (cart.length === 0 || isProcessingSale) {
      return;
    }

    setIsProcessingSale(true);
    setStatus('Completing sale and sending silent print job...');

    try {
      const result = await window.martAPI.completeSale({
        cart,
        discount: Number(discount || 0),
        openDrawer,
      });

      setCart([]);
      setDiscount(0);
      setProducts([]);
      setSearchTerm('');
      setStatus(buildSaleStatusMessage(result));
      await refreshSnapshot();
    } catch (error) {
      setStatus(error.message || 'Sale failed.');
    } finally {
      setIsProcessingSale(false);
    }
  }

  async function handleAddProduct(event) {
    event.preventDefault();

    try {
      const createdProduct = await window.martAPI.addProduct({
        barcode: newProduct.barcode,
        name: newProduct.name,
        sale_price: Number(newProduct.sale_price || 0),
        purchase_price: Number(newProduct.purchase_price || 0),
        stock_qty: Number(newProduct.stock_qty || 0),
      });

      setNewProduct({
        barcode: '',
        name: '',
        sale_price: '',
        purchase_price: '',
        stock_qty: '',
      });

      setStatus(`Added ${createdProduct.name} (${createdProduct.barcode}).`);
      setSearchTerm(createdProduct.barcode);
      setProducts([createdProduct]);
      await refreshSnapshot();
      await loadAllProducts(productFilter);
      await loadSales();
    } catch (error) {
      setStatus(error.message || 'Failed to add product.');
    }
  }

  async function handleProductListSearch(event) {
    event.preventDefault();

    try {
      const list = await loadAllProducts(productFilter);
      setStatus(`Showing ${list.length} product(s).`);
    } catch (error) {
      setStatus(error.message || 'Failed to filter products.');
    }
  }

  async function handleSalesSearch(event) {
    event.preventDefault();

    try {
      const rows = await loadSales(salesFilter);
      setStatus(`Showing ${rows.length} sale(s).`);
    } catch (error) {
      setStatus(error.message || 'Failed to filter sales.');
    }
  }

  async function toggleSaleDetails(saleId) {
    if (expandedSaleId === saleId) {
      setExpandedSaleId(null);
      return;
    }

    try {
      if (!saleItemsMap[saleId]) {
        const items = await window.martAPI.getSaleItems(saleId);
        setSaleItemsMap((current) => ({ ...current, [saleId]: items }));
      }

      if (!saleProfitMap[saleId]) {
        const profit = await window.martAPI.getSaleProfit(saleId);
        setSaleProfitMap((current) => ({ ...current, [saleId]: profit }));
      }

      setExpandedSaleId(saleId);
    } catch (error) {
      setStatus(error.message || 'Failed to load sale details.');
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-4 text-slate-100 md:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-4">
        <header className="rounded-3xl border border-amber-400/20 bg-slate-900/80 p-5 shadow-glow backdrop-blur">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.4em] text-amber-300/70">
                Local Mart POS
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-white md:text-4xl">
                Ahmad Mart Counter Console
              </h1>
              <p className="mt-2 text-sm text-slate-400">
                Dark-mode checkout UI with scanner-first workflow and silent Xprinter receipts.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <MetricCard label="Products" value={formatCurrency(snapshot.productCount)} />
              <MetricCard label="Today Sales" value={formatCurrency(snapshot.todaySales)} />
              <MetricCard label="Stock Value" value={formatCurrency(snapshot.stockValue)} />
            </div>
          </div>
        </header>

        <nav className="rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('checkout')}
              className={`rounded-xl px-4 py-2 text-sm font-semibold uppercase tracking-[0.2em] transition ${
                activeTab === 'checkout'
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-slate-700 text-slate-300 hover:border-amber-400 hover:text-white'
              }`}
            >
              Checkout
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`rounded-xl px-4 py-2 text-sm font-semibold uppercase tracking-[0.2em] transition ${
                activeTab === 'products'
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-slate-700 text-slate-300 hover:border-amber-400 hover:text-white'
              }`}
            >
              Products
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sales')}
              className={`rounded-xl px-4 py-2 text-sm font-semibold uppercase tracking-[0.2em] transition ${
                activeTab === 'sales'
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-slate-700 text-slate-300 hover:border-amber-400 hover:text-white'
              }`}
            >
              Sales
            </button>
          </div>
        </nav>

        {activeTab === 'checkout' ? (
          <>
            <div className="grid gap-4 xl:grid-cols-[1.25fr_0.9fr]">
          <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 shadow-2xl shadow-slate-950/40">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">Catalog Search</h2>
                <p className="text-sm text-slate-400">Manual lookup or barcode-triggered add-to-cart.</p>
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-right">
                <p className="text-xs uppercase tracking-[0.25em] text-emerald-300">Scanner Feed</p>
                <p className="mt-1 text-xl font-semibold text-emerald-100">{scannerFeed || 'Waiting...'}</p>
              </div>
            </div>

            <form className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={handleSearch}>
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search by barcode or product name"
                className="h-14 rounded-2xl border border-slate-700 bg-slate-950 px-4 text-lg text-white outline-none transition focus:border-amber-400"
              />
              <button
                type="submit"
                className="h-14 rounded-2xl bg-amber-400 px-6 text-sm font-semibold uppercase tracking-[0.25em] text-slate-950 transition hover:bg-amber-300"
              >
                Search
              </button>
            </form>

            <div className="mt-4 overflow-hidden rounded-3xl border border-slate-800">
              <div className="grid grid-cols-[1.3fr_110px_110px_130px] bg-slate-950/80 px-4 py-3 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
                <span>Product</span>
                <span>Price</span>
                <span>Stock</span>
                <span className="text-right">Action</span>
              </div>
              <div className="max-h-[420px] overflow-y-auto">
                {products.length === 0 ? (
                  <div className="px-4 py-10 text-center text-sm text-slate-500">
                    Search results will appear here.
                  </div>
                ) : (
                  products.map((product) => (
                    <div
                      key={product.barcode}
                      className="grid grid-cols-[1.3fr_110px_110px_130px] items-center border-t border-slate-800 px-4 py-4"
                    >
                      <div>
                        <p className="font-semibold text-white">{product.name}</p>
                        <p className="text-xs text-slate-500">{product.barcode}</p>
                      </div>
                      <p className="font-medium text-amber-300">{formatCurrency(product.sale_price)}</p>
                      <p className="text-slate-300">{formatCurrency(product.stock_qty)}</p>
                      <button
                        type="button"
                        onClick={() => addToCart(product)}
                        className="ml-auto rounded-xl border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-300 transition hover:bg-amber-400/10"
                      >
                        Add
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-800 bg-slate-900/95 p-4 shadow-2xl shadow-slate-950/40">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">Current Sale</h2>
                <p className="text-sm text-slate-400">React state cart with silent completion flow.</p>
              </div>
              <label className="flex items-center gap-2 rounded-full border border-slate-700 px-3 py-2 text-xs uppercase tracking-[0.2em] text-slate-300">
                <input
                  type="checkbox"
                  checked={openDrawer}
                  onChange={(event) => setOpenDrawer(event.target.checked)}
                  className="h-4 w-4 accent-amber-400"
                />
                Open Drawer
              </label>
            </div>

            <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-700 px-4 py-8 text-center text-sm text-slate-500">
                  Scan an item to begin the sale.
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.barcode} className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">{item.name}</p>
                        <p className="text-xs text-slate-500">{item.barcode}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <p className="text-sm font-semibold text-amber-300">
                          {formatCurrency(item.sale_price * item.qty)}
                        </p>
                        <button
                          type="button"
                          onClick={() => updateQty(item.barcode, 0)}
                          className="rounded-lg border border-rose-500/50 px-2 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-[0.25em] text-slate-500">Qty</span>
                        <input
                          type="number"
                          min="0"
                          max={item.stock_qty}
                          value={item.qty}
                          onChange={(event) => updateQty(item.barcode, event.target.value)}
                          className="h-11 w-20 rounded-xl border border-slate-700 bg-slate-900 px-3 text-center text-white outline-none focus:border-amber-400"
                        />
                      </div>
                      <p className="text-sm text-slate-400">Stock: {formatCurrency(item.stock_qty)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 rounded-3xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between py-2 text-sm text-slate-400">
                <span>Gross Total</span>
                <span>{formatCurrency(grossTotal)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <label className="text-sm text-slate-400">Discount</label>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                  className="h-11 w-32 rounded-xl border border-slate-700 bg-slate-900 px-3 text-right text-white outline-none focus:border-amber-400"
                />
              </div>
              <div className="flex items-center justify-between py-3 text-xl font-bold text-white">
                <span>Net Due</span>
                <span>{formatCurrency(netTotal)}</span>
              </div>
              <button
                type="button"
                onClick={completeSale}
                disabled={cart.length === 0 || isProcessingSale}
                className="mt-3 h-14 w-full rounded-2xl bg-emerald-500 text-base font-bold uppercase tracking-[0.3em] text-emerald-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                {isProcessingSale ? 'Processing...' : 'Complete Sale'}
              </button>
            </div>
          </section>
            </div>

            <section className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-amber-400/10 via-slate-900 to-slate-950 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.4em] text-amber-300/70">System Status</p>
              <p className="mt-4 rounded-2xl border border-amber-400/15 bg-slate-950/80 px-4 py-4 text-sm leading-7 text-slate-200">
                {status}
              </p>
              <div className="mt-4 grid gap-3 text-sm text-slate-400">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Database path: userData/mart.db
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Silent printing is configured through Electron main process using electron-pos-printer.
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Scanner input is captured even when no form field is focused.
                </div>
              </div>
            </section>
          </>
        ) : activeTab === 'products' ? (
          <>
            <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 shadow-2xl shadow-slate-950/40">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-white">All Products</h2>
                  <p className="text-sm text-slate-400">Browse inventory, stock levels, and pricing in one place.</p>
                </div>
                <form className="grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={handleProductListSearch}>
                  <input
                    value={productFilter}
                    onChange={(event) => setProductFilter(event.target.value)}
                    placeholder="Filter by barcode or name"
                    className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="h-11 rounded-xl bg-amber-400 px-4 text-xs font-semibold uppercase tracking-[0.2em] text-slate-950 transition hover:bg-amber-300"
                  >
                    Search
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductFilter('');
                      loadAllProducts('').then((list) => setStatus(`Showing ${list.length} product(s).`));
                    }}
                    className="h-11 rounded-xl border border-slate-700 px-4 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300 transition hover:border-amber-400 hover:text-white"
                  >
                    Clear
                  </button>
                </form>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <MetricCard label="Visible Products" value={formatCurrency(allProducts.length)} />
                <MetricCard label="Units In Stock" value={formatCurrency(totalUnitsInStock)} />
                <MetricCard label="Low Stock Items" value={formatCurrency(lowStockCount)} />
              </div>

              <div className="mt-4 overflow-hidden rounded-3xl border border-slate-800">
                <div className="grid grid-cols-[1.3fr_120px_120px_120px] bg-slate-950/80 px-4 py-3 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
                  <span>Product</span>
                  <span>Sale</span>
                  <span>Purchase</span>
                  <span>Stock</span>
                </div>
                <div className="max-h-[520px] overflow-y-auto">
                  {allProducts.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-slate-500">No products to show.</div>
                  ) : (
                    allProducts.map((product) => (
                      <div
                        key={product.barcode}
                        className="grid grid-cols-[1.3fr_120px_120px_120px] items-center border-t border-slate-800 px-4 py-3"
                      >
                        <div>
                          <p className="font-semibold text-white">{product.name}</p>
                          <p className="text-xs text-slate-500">{product.barcode}</p>
                        </div>
                        <p className="text-amber-300">{formatCurrency(product.sale_price)}</p>
                        <p className="text-slate-300">{formatCurrency(product.purchase_price)}</p>
                        <p
                          className={
                            Number(product.stock_qty) <= 5 ? 'font-semibold text-rose-300' : 'text-slate-200'
                          }
                        >
                          {formatCurrency(product.stock_qty)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-800 bg-slate-900/85 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">Add Product</h2>
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Catalog Setup</p>
              </div>

              <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={handleAddProduct}>
                <input
                  value={newProduct.barcode}
                  onChange={(event) => setNewProduct((current) => ({ ...current, barcode: event.target.value }))}
                  placeholder="Barcode"
                  required
                  className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                />
                <input
                  value={newProduct.name}
                  onChange={(event) => setNewProduct((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Product Name"
                  required
                  className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newProduct.sale_price}
                  onChange={(event) => setNewProduct((current) => ({ ...current, sale_price: event.target.value }))}
                  placeholder="Sale Price"
                  required
                  className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newProduct.purchase_price}
                  onChange={(event) =>
                    setNewProduct((current) => ({ ...current, purchase_price: event.target.value }))
                  }
                  placeholder="Purchase Price"
                  required
                  className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newProduct.stock_qty}
                  onChange={(event) => setNewProduct((current) => ({ ...current, stock_qty: event.target.value }))}
                  placeholder="Opening Stock"
                  required
                  className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-amber-400 px-4 text-sm font-semibold uppercase tracking-[0.2em] text-slate-950 transition hover:bg-amber-300"
                >
                  Save Product
                </button>
              </form>
            </section>

            <section className="rounded-3xl border border-slate-800 bg-slate-900/85 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Low Stock Watch</h2>
                <button
                  type="button"
                  onClick={() => refreshSnapshot().then(() => setStatus('Dashboard refreshed.'))}
                  className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300 transition hover:border-amber-400 hover:text-white"
                >
                  Refresh
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {snapshot.lowStock.length === 0 ? (
                  <p className="text-sm text-slate-500">No low-stock products.</p>
                ) : (
                  snapshot.lowStock.map((item) => (
                    <div
                      key={item.barcode}
                      className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium text-white">{item.name}</p>
                        <p className="text-xs text-slate-500">{item.barcode}</p>
                      </div>
                      <p className="text-sm font-semibold text-rose-300">{formatCurrency(item.stock_qty)} left</p>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-amber-400/10 via-slate-900 to-slate-950 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.4em] text-amber-300/70">System Status</p>
              <p className="mt-4 rounded-2xl border border-amber-400/15 bg-slate-950/80 px-4 py-4 text-sm leading-7 text-slate-200">
                {status}
              </p>
              <div className="mt-4 grid gap-3 text-sm text-slate-400">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Products in database: {formatCurrency(snapshot.productCount)}
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Estimated stock value: {formatCurrency(snapshot.stockValue)}
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Today sales: {formatCurrency(snapshot.todaySales)}
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 shadow-2xl shadow-slate-950/40">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-white">Sales History</h2>
                  <p className="text-sm text-slate-400">Every checkout is saved with date and time.</p>
                </div>
                <form className="grid gap-2 sm:grid-cols-[auto_auto_auto_auto]" onSubmit={handleSalesSearch}>
                  <input
                    type="date"
                    value={salesFilter.fromDate}
                    onChange={(event) =>
                      setSalesFilter((current) => ({ ...current, fromDate: event.target.value }))
                    }
                    className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                  />
                  <input
                    type="date"
                    value={salesFilter.toDate}
                    onChange={(event) => setSalesFilter((current) => ({ ...current, toDate: event.target.value }))}
                    className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="h-11 rounded-xl bg-amber-400 px-4 text-xs font-semibold uppercase tracking-[0.2em] text-slate-950 transition hover:bg-amber-300"
                  >
                    Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cleared = { fromDate: '', toDate: '' };
                      setSalesFilter(cleared);
                      loadSales(cleared).then((rows) => setStatus(`Showing ${rows.length} sale(s).`));
                    }}
                    className="h-11 rounded-xl border border-slate-700 px-4 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300 transition hover:border-amber-400 hover:text-white"
                  >
                    Clear
                  </button>
                </form>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <MetricCard label="Visible Sales" value={formatCurrency(sales.length)} />
                <MetricCard label="Net Amount" value={formatCurrency(salesNetTotal)} />
                <MetricCard label="Today Sales" value={formatCurrency(snapshot.todaySales)} />
              </div>

              <div className="mt-4 overflow-hidden rounded-3xl border border-slate-800">
                <div className="grid grid-cols-[90px_110px_110px_110px_110px_1fr_40px] bg-slate-950/80 px-4 py-3 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
                  <span>ID</span>
                  <span>Gross</span>
                  <span>Discount</span>
                  <span>Net</span>
                  <span>Profit</span>
                  <span>Date & Time</span>
                  <span></span>
                </div>
                <div className="max-h-[560px] overflow-y-auto">
                  {sales.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-slate-500">No sales found for selected filter.</div>
                  ) : (
                    sales.map((sale) => (
                      <div key={sale.id}>
                        <button
                          type="button"
                          onClick={() => toggleSaleDetails(sale.id)}
                          className="w-full grid grid-cols-[90px_110px_110px_110px_110px_1fr_40px] items-center border-t border-slate-800 px-4 py-3 text-left hover:bg-slate-950/50 transition"
                        >
                          <p className="font-semibold text-white">#{sale.id}</p>
                          <p className="text-slate-300">{formatCurrency(sale.total)}</p>
                          <p className="text-slate-300">{formatCurrency(sale.discount)}</p>
                          <p className="font-semibold text-emerald-300">{formatCurrency(sale.net)}</p>
                          <p className="font-semibold text-rose-300">
                            {saleProfitMap[sale.id] !== undefined ? formatCurrency(saleProfitMap[sale.id]) : '—'}
                          </p>
                          <p className="text-slate-300">{new Date(sale.timestamp).toLocaleString()}</p>
                          <p className="text-center text-amber-400">{expandedSaleId === sale.id ? '▼' : '▶'}</p>
                        </button>
                        {expandedSaleId === sale.id && saleItemsMap[sale.id] && (
                          <div className="border-t border-slate-700 bg-slate-950/30 px-4 py-4">
                            <div className="mb-4 rounded-xl border border-slate-700 bg-slate-950/50 px-3 py-2 grid grid-cols-3 gap-2 text-sm">
                              <div>
                                <p className="text-xs text-slate-500">Net Revenue</p>
                                <p className="font-semibold text-emerald-300">{formatCurrency(sale.net)}</p>
                              </div>
                              <div>
                                <p className="text-xs text-slate-500">Profit</p>
                                <p className="font-semibold text-rose-300">
                                  {saleProfitMap[sale.id] !== undefined ? formatCurrency(saleProfitMap[sale.id]) : '—'}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-slate-500">Profit %</p>
                                <p className="font-semibold text-blue-300">
                                  {saleProfitMap[sale.id] !== undefined && sale.net > 0
                                    ? `${((saleProfitMap[sale.id] / sale.net) * 100).toFixed(1)}%`
                                    : '—'}
                                </p>
                              </div>
                            </div>
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Items Sold</p>
                            <div className="space-y-2">
                              {saleItemsMap[sale.id].map((item, idx) => (
                                <div key={idx} className="rounded-xl border border-slate-700 bg-slate-950/50 px-3 py-2 flex justify-between items-center">
                                  <div>
                                    <p className="text-sm font-medium text-white">{item.name}</p>
                                    <p className="text-xs text-slate-500">{item.barcode}</p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-xs text-slate-400">{item.qty}x @ {formatCurrency(item.sale_price)}</p>
                                    <p className="text-sm font-semibold text-amber-300">{formatCurrency(item.line_total)}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-amber-400/10 via-slate-900 to-slate-950 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.4em] text-amber-300/70">Sales Notes</p>
              <div className="mt-4 grid gap-3 text-sm text-slate-300">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Checkout records are stored in SQLite table sales.
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Profit = (sale_price - purchase_price) × qty for each item.
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3">
                  Click any sale row to expand and see items, profit, and profit %.
                </div>
                <div className="rounded-2xl border border-amber-400/20 bg-slate-950/70 px-4 py-3 text-slate-200">
                  {status}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function MetricCard({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3">
      <p className="text-xs uppercase tracking-[0.25em] text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

export default App;