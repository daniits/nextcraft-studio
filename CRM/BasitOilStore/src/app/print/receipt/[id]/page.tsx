import { notFound } from "next/navigation";
import { getInvoice } from "@/lib/server/pos";
import { getSettings } from "@/lib/server/settings";
import { formatDateTime, formatDate, formatNum, formatRs } from "@/lib/utils";
import { PrintReady } from "../../print-ready";

export const dynamic = "force-dynamic";

/** 80mm thermal customer receipt. */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [inv, s] = await Promise.all([getInvoice(Number(id)), getSettings()]);
  if (!inv) notFound();
  const width = Number(s.receiptWidthMm) || 80;
  const customerBalance = inv.customer?.balance ?? inv.remaining;
  const oldPaid = inv.payments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="receipt">
      <style>{`
        @page { size: ${width}mm auto; margin: 0; }
        html, body { background: #fff !important; margin: 0; padding: 0; }
        .receipt { width: ${width}mm; box-sizing: border-box; padding: 3mm 4mm 6mm; color: #000;
                   font-family: "Segoe UI", Arial, sans-serif; font-size: 11.5px; line-height: 1.35; }
        .c { text-align: center; } .r { text-align: right; } .b { font-weight: 700; }
        .shop { font-size: 20px; font-weight: 800; letter-spacing: 1px; }
        .hr { border-top: 1px dashed #000; margin: 5px 0; }
        .hr2 { border-top: 2px solid #000; margin: 5px 0; }
        table { width: 100%; border-collapse: collapse; }
        td, th { padding: 1.5px 0; vertical-align: top; }
        th { font-size: 10.5px; text-align: left; border-bottom: 1px solid #000; }
        .kv td:first-child { width: 42%; }
        .big { font-size: 15px; font-weight: 800; }
        .box { border: 1.5px solid #000; padding: 4px; margin-top: 6px; text-align: center; font-weight: 700; }
      `}</style>

      <div className="c shop">{s.shopName}</div>
      {s.shopTagline && <div className="c">{s.shopTagline}</div>}
      {s.shopAddress && <div className="c">{s.shopAddress}</div>}
      {s.shopPhone && <div className="c">Ph: {s.shopPhone}</div>}
      <div className="hr2" />

      <table className="kv">
        <tbody>
          <tr><td>Invoice #</td><td className="b">{inv.invoiceNo}</td></tr>
          <tr><td>Date/Time</td><td>{formatDateTime(inv.createdAt)}</td></tr>
          {inv.customerName && <tr><td>Customer</td><td>{inv.customerName}</td></tr>}
          {inv.customerPhone && <tr><td>Mobile</td><td>{inv.customerPhone}</td></tr>}
          {inv.vehicleNumber && <tr><td>Vehicle #</td><td className="b">{inv.vehicleNumber}{inv.vehicleModel ? ` (${inv.vehicleModel})` : ""}</td></tr>}
          {inv.presentKm != null && <tr><td>Present KM</td><td>{formatNum(inv.presentKm)}</td></tr>}
          {inv.nextKm != null && <tr><td>Next KM</td><td className="b">{formatNum(inv.nextKm)}</td></tr>}
        </tbody>
      </table>
      <div className="hr" />

      <table>
        <thead>
          <tr><th>Item</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amt</th></tr>
        </thead>
        <tbody>
          {inv.items.map((it) => (
            <tr key={it.id}>
              <td>{it.name}</td>
              <td className="r">{formatNum(it.quantity, 3)}{it.unit === "L" ? "L" : ""}</td>
              <td className="r">{formatRs(it.unitPrice, { prefix: false })}</td>
              <td className="r">{formatRs(it.total, { prefix: false })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="hr" />

      <table className="kv">
        <tbody>
          {inv.discount > 0 && (
            <>
              <tr><td>Total</td><td className="r">{formatRs(inv.subtotal)}</td></tr>
              <tr><td>Discount</td><td className="r">- {formatRs(inv.discount)}</td></tr>
              <tr><td colSpan={2}><div className="hr" /></td></tr>
            </>
          )}
          <tr className="big"><td>TOTAL</td><td className="r">{formatRs(inv.total)}</td></tr>
          {inv.remaining > 0 && (
            <>
              <tr><td>Paid</td><td className="r">{formatRs(inv.paidAmount)}</td></tr>
              <tr className="b"><td>Remaining</td><td className="r">{formatRs(inv.remaining)}</td></tr>
            </>
          )}
          {inv.remaining > 0 && inv.dueDate && (
            <tr className="b"><td>Udhaar due date</td><td className="r">{formatDate(inv.dueDate)}</td></tr>
          )}
          {oldPaid > 0 && <tr><td>Old balance paid</td><td className="r">{formatRs(oldPaid)}</td></tr>}
          {inv.customer && customerBalance > 0 && (
            <tr className="b"><td>Total Khata Due</td><td className="r">{formatRs(customerBalance)}</td></tr>
          )}
        </tbody>
      </table>
      <div className="hr" />

      {inv.workerName && <div>Serviced by: <span className="b">{inv.workerName}</span></div>}
      {s.receiptFooter && <div className="c" style={{ marginTop: 6 }}>{s.receiptFooter}</div>}
      <div className="c" style={{ marginTop: 4, fontSize: 9 }}>.</div>
      <PrintReady />
    </div>
  );
}
