-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "udhaarDueDate" DATETIME;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Invoice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoiceNo" TEXT NOT NULL,
    "customerId" INTEGER,
    "vehicleId" INTEGER,
    "workerId" INTEGER,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "vehicleNumber" TEXT,
    "vehicleModel" TEXT,
    "workerName" TEXT,
    "presentKm" INTEGER,
    "nextKm" INTEGER,
    "nextServiceDate" DATETIME,
    "subtotal" REAL NOT NULL,
    "discount" REAL NOT NULL DEFAULT 0,
    "total" REAL NOT NULL,
    "paidAmount" REAL NOT NULL,
    "remaining" REAL NOT NULL DEFAULT 0,
    "costTotal" REAL NOT NULL DEFAULT 0,
    "oilFilter" BOOLEAN NOT NULL DEFAULT false,
    "airFilter" BOOLEAN NOT NULL DEFAULT false,
    "acFilter" BOOLEAN NOT NULL DEFAULT false,
    "dueDate" DATETIME,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Invoice_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Invoice_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Invoice" ("costTotal", "createdAt", "customerId", "customerName", "customerPhone", "discount", "id", "invoiceNo", "nextKm", "nextServiceDate", "note", "paidAmount", "presentKm", "remaining", "subtotal", "total", "vehicleId", "vehicleModel", "vehicleNumber", "workerId", "workerName") SELECT "costTotal", "createdAt", "customerId", "customerName", "customerPhone", "discount", "id", "invoiceNo", "nextKm", "nextServiceDate", "note", "paidAmount", "presentKm", "remaining", "subtotal", "total", "vehicleId", "vehicleModel", "vehicleNumber", "workerId", "workerName" FROM "Invoice";
DROP TABLE "Invoice";
ALTER TABLE "new_Invoice" RENAME TO "Invoice";
CREATE UNIQUE INDEX "Invoice_invoiceNo_key" ON "Invoice"("invoiceNo");
CREATE INDEX "Invoice_createdAt_idx" ON "Invoice"("createdAt");
CREATE INDEX "Invoice_vehicleNumber_idx" ON "Invoice"("vehicleNumber");
CREATE INDEX "Invoice_customerPhone_idx" ON "Invoice"("customerPhone");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
