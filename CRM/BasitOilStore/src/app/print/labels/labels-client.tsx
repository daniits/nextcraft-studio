"use client";
import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

interface Label {
  name: string;
  price: string;
  barcode: string;
}

export function BarcodeLabels({ labels, shopName, widthMm, heightMm }: { labels: Label[]; shopName: string; widthMm: number; heightMm: number }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    root.current?.querySelectorAll<SVGSVGElement>("svg[data-code]").forEach((svg) => {
      try {
        JsBarcode(svg, svg.dataset.code!, { format: "CODE128", displayValue: true, fontSize: 11, height: 34, margin: 0, width: 1.4, textMargin: 1 });
      } catch {
        svg.outerHTML = `<div style="font-size:10px">${svg.dataset.code}</div>`;
      }
    });
    requestAnimationFrame(() => (window.__PRINT_READY = true));
  }, []);

  return (
    <div ref={root}>
      <style>{`
        @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
        html, body { margin: 0; padding: 0; background: #fff !important; }
        .lbl { width: ${widthMm}mm; height: ${heightMm}mm; box-sizing: border-box; padding: 1mm 1.5mm; overflow: hidden;
               display: flex; flex-direction: column; align-items: center; justify-content: space-between;
               page-break-after: always; break-after: page; font-family: Arial, sans-serif; color: #000; }
        .lbl:last-child { page-break-after: auto; break-after: auto; }
        .top { width: 100%; display: flex; justify-content: space-between; font-size: 8px; font-weight: 700; }
        .nm { width: 100%; font-size: 9px; font-weight: 600; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        svg { max-width: 100%; height: auto; max-height: ${Math.max(10, heightMm - 9)}mm; }
        @media screen { body { background: #ddd !important; } .lbl { background: #fff; margin: 4px; outline: 1px dashed #999; } }
      `}</style>
      {labels.length === 0 && <p style={{ padding: 20 }}>No labels selected (products need a barcode).</p>}
      {labels.map((l, i) => (
        <div className="lbl" key={i}>
          <div className="top">
            <span>{shopName}</span>
            <span>{l.price}</span>
          </div>
          <div className="nm">{l.name}</div>
          <svg data-code={l.barcode} />
        </div>
      ))}
    </div>
  );
}
