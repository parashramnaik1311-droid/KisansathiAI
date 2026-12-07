"use client";

import React from "react";
import { useRouter } from "next/navigation";
import PublicWebsiteLanding from "@/components/PublicWebsiteLanding";
import { useKisan } from "@/context/KisanContext";

export default function WebsiteShowcasePage() {
  const router = useRouter();
  const { supabaseUser } = useKisan();

  return (
    <PublicWebsiteLanding
      isAuthenticated={Boolean(supabaseUser)}
      onOpenLogin={() => router.push("/login")}
    />
  );
}
