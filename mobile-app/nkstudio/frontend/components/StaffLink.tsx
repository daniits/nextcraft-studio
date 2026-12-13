"use client";

import { useSyncExternalStore } from "react";
import { SITE } from "@/lib/config";
import { isNativeApp } from "@/lib/native";
import { IconLock } from "./Icons";

const noSubscribe = () => () => {};

/** Small "Studio login" link — the Android app has no admin pages of its own, so it opens the live one. */
export default function StaffLink() {
  const inApp = useSyncExternalStore(noSubscribe, isNativeApp, () => false);
  return (
    <a href={inApp ? `${SITE.url}/admin` : "/admin"} className="footer__staff" rel="nofollow">
      <IconLock /> Studio login
    </a>
  );
}
