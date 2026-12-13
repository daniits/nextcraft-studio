import { QRCodeSVG } from "qrcode.react";
import { SITE } from "@/lib/config";

/**
 * Real, scannable QR that opens the live website's gallery flow with the demo PIN prefilled.
 * Uses the public URL (not the current origin) so it also works when shown inside the Android app.
 */
export default function EventQr({ size = 168 }: { size?: number }) {
  return (
    <QRCodeSVG
      value={`${SITE.url}/?pin=${SITE.demoPin}`}
      size={size}
      level="H"
      marginSize={2}
      bgColor="#FFFFFF"
      fgColor="#0A0A0A"
      title="Scan to open the demo event gallery"
      imageSettings={{ src: "/logo-sm.png", height: size * 0.22, width: size * 0.22, excavate: true }}
    />
  );
}
