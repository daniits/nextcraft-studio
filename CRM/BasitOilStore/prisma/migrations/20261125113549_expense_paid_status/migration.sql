-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Expense" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "category" TEXT NOT NULL,
    "quantity" REAL,
    "unitPrice" REAL,
    "amount" REAL NOT NULL,
    "paidTo" TEXT,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "note" TEXT,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "paidAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Expense" ("amount", "category", "createdAt", "date", "id", "method", "note", "paidTo", "quantity", "unitPrice") SELECT "amount", "category", "createdAt", "date", "id", "method", "note", "paidTo", "quantity", "unitPrice" FROM "Expense";
DROP TABLE "Expense";
ALTER TABLE "new_Expense" RENAME TO "Expense";
CREATE INDEX "Expense_date_idx" ON "Expense"("date");
CREATE INDEX "Expense_isPaid_idx" ON "Expense"("isPaid");
CREATE INDEX "Expense_category_date_idx" ON "Expense"("category", "date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
