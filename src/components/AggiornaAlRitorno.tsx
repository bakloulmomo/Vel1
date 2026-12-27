"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Quando l'autista torna sull'app (per esempio da Maps) rilegge i viaggi, senza che debba fare nulla. */
export function AggiornaAlRitorno() {
  const router = useRouter();
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [router]);
  return null;
}
