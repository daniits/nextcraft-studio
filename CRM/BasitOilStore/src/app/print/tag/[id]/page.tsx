import { notFound } from "next/navigation";
import { getInvoice } from "@/lib/server/pos";
import { getSettings } from "@/lib/server/settings";
import { formatDate, formatNum } from "@/lib/utils";
import { invoiceFilters } from "@/lib/stock";
import { PrintReady } from "../../print-ready";

export const dynamic = "force-dynamic";


/** Gear / indicator service-reminder tag (compact vertical sticker). */
export default async function TagPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [inv, s] = await Promise.all([getInvoice(Number(id)), getSettings()]);
  if (!inv) notFound();
  const width = Number(s.tagWidthMm) || 58;

  const oils = inv.items.filter((i) => i.productType === "OIL");
  const oilName = oils.map((o) => o.name).join(" + ") || "-";
  const oilQty = oils.reduce((sum, o) => sum + o.quantity, 0);
  const f = invoiceFilters(inv);
  const checks = [
    { label: "Oil Filter", on: f.oil },
    { label: "Air Filter", on: f.air },
    { label: "AC Filter", on: f.ac },
  ];

  const rows: [string, string][] = [
    ["Vehicle #", inv.vehicleNumber ?? "-"],
    ["Date", formatDate(inv.createdAt)],
    ["Oil", oilName],
    ["Qty (L)", oilQty ? formatNum(oilQty, 2) : "-"],
    ["Present KM", inv.presentKm != null ? formatNum(inv.presentKm) : "-"],
    ["Next KM", inv.nextKm != null ? formatNum(inv.nextKm) : "-"],
  ];

  return (
    <div className="tag">
      <style>{`
        @page { size: ${width}mm auto; margin: 0; }
        html, body { background: #fff !important; margin: 0; padding: 0; }
        .tag { width: ${width}mm; box-sizing: border-box; padding: 2.5mm; color: #000;
               font-family: "Segoe UI", Arial, sans-serif; font-size: 11px; }
        .frame { border: 2px solid #000; border-radius: 3mm; overflow: hidden; }
        .head { background: #000; color: #fff; text-align: center; padding: 4px 2px 3px; }
        .head .n { font-size: 17px; font-weight: 800; letter-spacing: 1.5px; }
        .head .t { font-size: 8.5px; letter-spacing: .5px; }
        .row { display: flex; border-bottom: 1px solid #000; min-height: 6.2mm; align-items: center; }
        .row .k { width: 40%; padding: 2px 4px; font-weight: 600; border-right: 1px solid #000; align-self: stretch; display:flex; align-items:center; }
        .row .v { flex: 1; padding: 2px 4px; font-weight: 700; word-break: break-word; }
        .row.hl .v { font-size: 14px; }
        .checks { padding: 4px 5px 2px; }
        .chk { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-weight: 600; font-size: 12px; }
        .box { width: 13px; height: 13px; border: 1.5px solid #000; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 900; line-height: 1; }
        .foot { text-align: center; font-size: 8.5px; padding: 3px; border-top: 1px solid #000; }
      `}</style>
      <div className="frame">
        <div className="head">
          <div className="n">{s.shopName || "BASIT OIL STORE"}</div>
          <div className="t">OIL CHANGE REMINDER</div>
        </div>
        {rows.map(([k, v]) => (
          <div key={k} className={`row${k === "Next KM" ? " hl" : ""}`}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
        <div className="checks">
          {checks.map((c) => (
            <div key={c.label} className="chk">
              <span className="box">{c.on ? "✓" : ""}</span> {c.label}
            </div>
          ))}
        </div>
        {s.shopPhone && <div className="foot">{s.shopPhone}</div>}
      </div>
      <PrintReady />
    </div>
  );
}
