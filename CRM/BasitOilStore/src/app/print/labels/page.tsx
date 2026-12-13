import { prisma } from "@/lib/server/db";
import { getSettings } from "@/lib/server/settings";
import { formatRs } from "@/lib/utils";
import { salePricePerUnit, isOil , productLabel } from "@/lib/stock";
import { BarcodeLabels } from "./labels-client";

export const dynamic = "force-dynamic";

/** Bulk adhesive barcode labels. ?items=12:3,15:1  (productId:copies) */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ items?: string }> }) {
  const { items = "" } = await searchParams;
  const wanted = items
    .split(",")
    .map((p) => p.split(":").map(Number))
    .filter(([id, n]) => id > 0 && n > 0)
    .map(([id, n]) => ({ id, copies: Math.min(n, 500) }));

  const [products, s] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: wanted.map((w) => w.id) } } }),
    getSettings(),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const labels = wanted.flatMap(({ id, copies }) => {
    const p = byId.get(id);
    if (!p?.barcode) return [];
    const price = isOil(p)
      ? `${formatRs(p.salePricePerPack)} / ${p.packSizeLiters}L`
      : formatRs(salePricePerUnit(p));
    const name = productLabel(p);
    return Array.from({ length: copies }, () => ({ name, price, barcode: p.barcode! }));
  });

  return (
    <BarcodeLabels
      labels={labels}
      shopName={s.shopName}
      widthMm={Number(s.labelWidthMm) || 50}
      heightMm={Number(s.labelHeightMm) || 25}
    />
  );
}
