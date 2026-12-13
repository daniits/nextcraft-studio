/** JSON shapes returned by the API (dates arrive as ISO strings). */
import type {
  Customer as PCustomer, CustomerPayment as PCustomerPayment, Expense as PExpense, Invoice as PInvoice, InvoiceItem as PInvoiceItem,
  MessageQueue as PMessage, Product as PProduct, StockMovement as PStockMovement, Supplier as PSupplier,
  SupplierTransaction as PSupplierTransaction, Vehicle as PVehicle, Worker as PWorker,
} from "@prisma/client";

type Jsonify<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export type Product = Jsonify<PProduct>;
export type Supplier = Jsonify<PSupplier>;
export type SupplierTransaction = Jsonify<PSupplierTransaction>;
export type StockMovement = Jsonify<PStockMovement>;
export type Customer = Jsonify<PCustomer>;
export type Vehicle = Jsonify<PVehicle>;
export type Worker = Jsonify<PWorker>;
export type Invoice = Jsonify<PInvoice>;
export type InvoiceItem = Jsonify<PInvoiceItem>;
export type CustomerPayment = Jsonify<PCustomerPayment>;
export type Message = Jsonify<PMessage>;
export type Expense = Jsonify<PExpense>;

export type InvoiceWithItems = Invoice & { items: InvoiceItem[] };
export type Settings = Record<string, string>;
