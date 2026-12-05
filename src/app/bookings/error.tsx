"use client";

import React from "react";
import RouteErrorFallback from "@/components/RouteErrorFallback";

export default function BookingsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback error={error} reset={reset} />;
}
