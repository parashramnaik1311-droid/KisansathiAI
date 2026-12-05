export type AppKey = "buyer" | "seller" | "partner";
export type RolloutMode = "none" | "testing" | "all";

export const CURRENT_KISAN_APP_VERSION =
  process.env.NEXT_PUBLIC_APP_VERSION?.trim() || "1.0.0";

export interface ClientAppEvaluation {
  app: AppKey;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  maintenanceEndsAt: string | null;
  updateAvailable: boolean;
  isForceUpdate: boolean;
  rolloutMode: RolloutMode;
  isTesterEligible: boolean;
  currentVersion: string | null;
  minVersion: string;
  latestVersion: string;
  storeUrl: string;
  updateTitle: string;
  updateNotes: string;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

export function normalizePhoneDigits(phone: string | null | undefined): string {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || "0")
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((part) => {
        const num = parseInt(part.replace(/[^0-9]/g, ""), 10);
        return Number.isFinite(num) ? num : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

function deterministicRolloutBucket(identifier: string): number {
  const input = identifier.trim().toLowerCase();
  if (!input) return 99;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100;
}

export function evaluateAppSettingsRows(params: {
  appKey: AppKey;
  appRow?: Record<string, unknown> | null;
  defaultRow?: Record<string, unknown> | null;
  platform?: "android" | "ios";
  currentVersion?: string | null;
  userId?: string | null;
  phone?: string | null;
  email?: string | null;
}): ClientAppEvaluation {
  const { appKey, appRow, defaultRow } = params;
  const platform = params.platform === "ios" ? "ios" : "android";

  const minVersion = String(
    (platform === "ios"
      ? appRow?.min_ios_version ?? defaultRow?.min_ios_version
      : appRow?.min_android_version ?? defaultRow?.min_android_version) || "1.0.0"
  );
  const latestVersion = String(
    (platform === "ios"
      ? appRow?.latest_ios_version ?? defaultRow?.latest_ios_version
      : appRow?.latest_android_version ?? defaultRow?.latest_android_version) || "1.0.0"
  );
  const storeUrl = String(
    (platform === "ios" ? appRow?.ios_store_url : appRow?.android_store_url) || ""
  );

  const globalMaint = Boolean(defaultRow?.maintenance_mode ?? false);
  const appMaint = Boolean(appRow?.maintenance_mode ?? false);
  const maintenanceMode = globalMaint || appMaint;
  const maintenanceMessage = String(
    (appMaint ? appRow?.maintenance_message : defaultRow?.maintenance_message) ||
      appRow?.maintenance_message ||
      defaultRow?.maintenance_message ||
      "Scheduled maintenance in progress. We will be back shortly."
  );
  const maintenanceEndsAt =
    (appMaint ? appRow?.maintenance_ends_at : defaultRow?.maintenance_ends_at) ??
    appRow?.maintenance_ends_at ??
    defaultRow?.maintenance_ends_at ??
    null;

  const forceUpdate = Boolean(appRow?.force_update ?? defaultRow?.force_update ?? false);
  const rawRollout = String(appRow?.update_rollout_mode || "all");
  const rolloutMode: RolloutMode =
    forceUpdate
      ? "all"
      : rawRollout === "none" || rawRollout === "testing" || rawRollout === "all"
      ? rawRollout
      : "all";

  const updateTitle = String(
    appRow?.update_title ||
      (appKey === "seller"
        ? "New Seller App Update"
        : appKey === "partner"
        ? "New Partner App Update"
        : "New Buyer App Update")
  );
  const updateNotes = String(
    appRow?.update_notes || "Performance improvements, bug fixes, and latest features."
  );

  const currentVersion = params.currentVersion?.trim() || CURRENT_KISAN_APP_VERSION;
  const isOutdatedFromLatest = compareSemver(currentVersion, latestVersion) < 0;
  const isBelowMin = compareSemver(currentVersion, minVersion) < 0;

  if (forceUpdate) {
    return {
      app: appKey,
      maintenanceMode,
      maintenanceMessage,
      maintenanceEndsAt: maintenanceEndsAt ? String(maintenanceEndsAt) : null,
      updateAvailable: isOutdatedFromLatest || isBelowMin,
      isForceUpdate: isOutdatedFromLatest || isBelowMin,
      rolloutMode: "all",
      isTesterEligible: true,
      currentVersion,
      minVersion,
      latestVersion,
      storeUrl,
      updateTitle,
      updateNotes,
    };
  }

  if (rolloutMode === "none") {
    return {
      app: appKey,
      maintenanceMode,
      maintenanceMessage,
      maintenanceEndsAt: maintenanceEndsAt ? String(maintenanceEndsAt) : null,
      updateAvailable: false,
      isForceUpdate: false,
      rolloutMode: "none",
      isTesterEligible: false,
      currentVersion,
      minVersion,
      latestVersion,
      storeUrl,
      updateTitle,
      updateNotes,
    };
  }

  if (rolloutMode === "testing") {
    const uid = String(params.userId || "").trim().toLowerCase();
    const phoneDigits = normalizePhoneDigits(params.phone);
    const emailLower = String(params.email || "").trim().toLowerCase();

    const testUserIds = toStringArray(appRow?.test_user_ids).map((s) => s.toLowerCase());
    const testPhones = toStringArray(appRow?.test_phones).map(normalizePhoneDigits).filter(Boolean);
    const testEmails = toStringArray(appRow?.test_emails).map((s) => s.toLowerCase());
    const pct = Math.max(0, Math.min(100, Math.round(Number(appRow?.rollout_percentage ?? 0))));
    const testForce = Boolean(appRow?.test_force_update ?? false);

    const matchesUid = Boolean(uid && testUserIds.includes(uid));
    const matchesPhone = Boolean(phoneDigits && testPhones.includes(phoneDigits));
    const matchesEmail = Boolean(emailLower && testEmails.includes(emailLower));
    const bucketKey = uid || phoneDigits || emailLower;
    const matchesPct =
      pct >= 100 || (pct > 0 && Boolean(bucketKey) && deterministicRolloutBucket(bucketKey) < pct);
    const isTester = matchesUid || matchesPhone || matchesEmail || matchesPct;

    return {
      app: appKey,
      maintenanceMode,
      maintenanceMessage,
      maintenanceEndsAt: maintenanceEndsAt ? String(maintenanceEndsAt) : null,
      updateAvailable: isTester ? isOutdatedFromLatest || isBelowMin : false,
      isForceUpdate: isTester
        ? Boolean(testForce && (isOutdatedFromLatest || isBelowMin)) || isBelowMin
        : false,
      rolloutMode: "testing",
      isTesterEligible: isTester,
      currentVersion,
      minVersion,
      latestVersion,
      storeUrl,
      updateTitle,
      updateNotes,
    };
  }

  return {
    app: appKey,
    maintenanceMode,
    maintenanceMessage,
    maintenanceEndsAt: maintenanceEndsAt ? String(maintenanceEndsAt) : null,
    updateAvailable: isOutdatedFromLatest || isBelowMin,
    isForceUpdate: isBelowMin,
    rolloutMode: "all",
    isTesterEligible: true,
    currentVersion,
    minVersion,
    latestVersion,
    storeUrl,
    updateTitle,
    updateNotes,
  };
}
