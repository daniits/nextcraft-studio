"use client";

import { useEffect, useRef, useState } from "react";
import { ADS } from "@/lib/config";
import { isNativeApp } from "@/lib/native";
import { useModals } from "./ModalProvider";

type AdMobModule = typeof import("@capacitor-community/admob");

/**
 * Native AdMob banner pinned to the bottom of the screen — Android app only.
 * The banner height is written to the --ad-h CSS variable so the floating
 * WhatsApp bar and the page footer sit above it instead of under it.
 * Hidden while the PIN screen or a private gallery is open, unless that studio is on the FREE plan.
 */
export default function AdBanner() {
  const { active, galleryAds } = useModals();
  // Hide over the PIN screen and private galleries — except galleries of FREE-plan studios
  const hidden = active !== null && !galleryAds;
  const admob = useRef<AdMobModule | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ADS.enabled || !isNativeApp()) return;
    let cancelled = false;
    const root = document.documentElement;
    let removeListener: (() => void) | undefined;

    (async () => {
      try {
        const mod = await import("@capacitor-community/admob");
        const { AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize } = mod;

        await AdMob.initialize({
          initializeForTesting: ADS.testing,
          testingDevices: ADS.testingDevices,
        });

        // Google consent form (only shown where the law requires it, e.g. EU/UK users)
        try {
          const consent = await AdMob.requestConsentInfo();
          if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
            await AdMob.showConsentForm();
          }
        } catch {
          /* consent is optional for most regions */
        }

        const handle = await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
          root.style.setProperty("--ad-h", `${Math.round(size.height)}px`);
        });
        removeListener = () => void handle.remove();

        if (cancelled) return;
        await AdMob.showBanner({
          adId: ADS.bannerId,
          adSize: BannerAdSize.ADAPTIVE_BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
          margin: 0,
          isTesting: ADS.testing,
        });
        admob.current = mod;
        setReady(true);
      } catch (err) {
        console.warn("[AdMob] banner failed to load", err);
      }
    })();

    return () => {
      cancelled = true;
      removeListener?.();
      root.style.removeProperty("--ad-h");
      admob.current?.AdMob.removeBanner().catch(() => {});
    };
  }, []);

  // Keep the private client gallery ad-free
  useEffect(() => {
    if (!ready || !admob.current) return;
    const { AdMob } = admob.current;
    const root = document.documentElement;
    if (hidden) {
      root.dataset.adHidden = "true";
      AdMob.hideBanner().catch(() => {});
    } else {
      delete root.dataset.adHidden;
      AdMob.resumeBanner().catch(() => {});
    }
  }, [hidden, ready]);

  return null;
}
