"use client";

import { useEffect } from "react";
import { markLibrarySeen } from "@/app/actions/member";

/** Marks the Library as visited once she has actually opened it (not when a link is prefetched). */
export function SeenMarker() {
  useEffect(() => {
    const t = setTimeout(() => void markLibrarySeen(), 2500);
    return () => clearTimeout(t);
  }, []);
  return null;
}
