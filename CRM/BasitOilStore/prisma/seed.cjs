/* Demo data for development: `npm run db:seed` (only runs on an empty products table). */
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const r2 = (n) => Math.round(n * 100) / 100;

async function main() {
  if ((await prisma.product.count()) > 0) {
    console.log("Products already exist — skipping seed.");
    return;
  }
  await prisma.worker.createMany({ data: [{ name: "Ali" }, { name: "Usman" }, { name: "Bilal" }] });

  const supplier = await prisma.supplier.create({
    data: { name: "Lahore Lubricants Traders", contactPerson: "Haji Akram", phone: "03001234567" },
  });

  // [name, type, subType, brand, packL, packsOrPcs, buy, sell]
  const items = [
    ["Helix HX7 10W-40", "OIL", null, "Shell", 4, 6, 7600, 8800],
    ["Quartz 7000 10W-40", "OIL", null, "Total", 3, 5, 2550, 3000],
    ["X7 5W-30", "OIL", null, "ZIC", 1, 12, 1450, 1750],
    ["Magnatec 5W-30", "OIL", null, "Castrol", 3.5, 1, 4300, 5000],
    ["Oil Filter Corolla/Yaris", "FILTER", "OIL_FILTER", "Toyota", null, 10, 650, 900],
    ["Air Filter Corolla", "FILTER", "AIR_FILTER", "Guard", null, 6, 900, 1300],
    ["AC Filter Civic", "FILTER", "AC_FILTER", "Honda", null, 1, 800, 1200],
    ["Coolant 1L", "OTHER", "Coolant", "Prestone", null, 8, 700, 950],
  ];

  let totalBill = 0;
  for (const [i, [name, type, subType, brand, packL, qty, buy, sell]] of items.entries()) {
    const oil = type === "OIL";
    const stock = oil ? qty * packL : qty;
    const p = await prisma.product.create({
      data: {
        name, type, subType, brand,
        barcode: `BA${String(i + 1).padStart(6, "0")}`,
        packSizeLiters: oil ? packL : null,
        totalLiters: oil ? stock : 0,
        stockQty: oil ? 0 : stock,
        purchasePricePerPack: buy,
        salePricePerPack: sell,
        salePricePerLiter: oil ? r2(sell / packL) : null,
      },
    });
    const unitCost = oil ? buy / packL : buy;
    await prisma.stockMovement.create({
      data: { productId: p.id, type: "PURCHASE", quantity: stock, unitCost: r2(unitCost), totalValue: r2(stock * unitCost), stockAfter: stock, supplierId: supplier.id, reason: "Opening stock" },
    });
    totalBill += qty * buy;
  }

  const paid = 50000;
  const balance = r2(totalBill - paid);
  await prisma.supplierTransaction.create({
    data: { supplierId: supplier.id, type: "PURCHASE", billNo: "OPEN-1", totalBill, paidAmount: paid, balanceDelta: balance, balanceAfter: balance, note: "Opening stock" },
  });
  await prisma.supplier.update({ where: { id: supplier.id }, data: { balance } });
  console.log(`Seeded ${items.length} products, 3 workers, 1 supplier (balance Rs. ${balance}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
