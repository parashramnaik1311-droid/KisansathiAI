import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { haversineKm, isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import { isBannedPesticide } from "@/lib/pesticideSafety";
import { isValidGstOrAgroLicense, syncUserSecurityProfile } from "@/lib/antiFraud";
import {
  loadAllEntityPhotos,
  uploadAndSaveEntityPhotos,
  uploadSellerKycDocuments,
  checkSellerListingQuota,
} from "@/lib/listingPhotos";
import { verifySellerKycDocuments, sendSellerAppNotification } from "@/lib/kycAutoVerify";
import {
  CATALOG_PRESETS,
  inferProductCategory,
  inferShopType,
  normalizeCategoryId,
  PRODUCT_CATEGORY_META,
} from "@/lib/productCategories";
import { checkAccountSuspension } from "@/lib/suspensionCheck";
import { claimReferralCodeForRole } from "@/lib/referral";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

const REMEDY_SYNONYMS = {
  "निंबोळी": ["neem", "azadirachtin"],
  "नीम": ["neem", "azadirachtin"],
  "कॉपर": ["copper", "oxychloride", "hydroxide"],
  "सल्फर": ["sulphur", "sulfur"],
  "मॅन्कोझेब": ["mancozeb"],
  "कार्बेन्डाझिम": ["carbendazim"],
  "ट्रायकोडर्मा": ["trichoderma"],
  "इमिडाक्लोप्रिड": ["imidacloprid"],
  "अॅझोक्सीस्ट्रोबिन": ["azoxystrobin"],
  "हेक्साकोनॅझोल": ["hexaconazole"],
  "प्रॉपिकोनॅझोल": ["propiconazole"],
};

function extractRemedyTokens(terms) {
  const stop = new Set([
    "spray",
    "water",
    "powder",
    "liquid",
    "broad",
    "spectrum",
    "fungicide",
    "insecticide",
    "pesticide",
    "organic",
    "chemical",
    "consult",
    "agro",
    "center",
    "solution",
  ]);
  const tokens = new Set();
  for (const term of terms) {
    const clean = String(term || "").toLowerCase();
    for (const [k, aliases] of Object.entries(REMEDY_SYNONYMS)) {
      if (clean.includes(k)) {
        for (const al of aliases) tokens.add(al);
      }
    }
    const parts = clean
      .replace(/[0-9]+%?/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w));
    for (const p of parts) tokens.add(p);
  }
  return Array.from(tokens);
}

async function fetchOsmNearbyShops(lat, lng, radiusMeters = 15000) {
  if (!isValidCoords(lat, lng)) return [];
  const query = `[out:json][timeout:6];(node["shop"~"agrarian|farm|garden_centre"](around:${radiusMeters},${lat},${lng});way["shop"~"agrarian|farm|garden_centre"](around:${radiusMeters},${lat},${lng});node["name"~"Krishi|Krushi|Agro|Fertilizer|Seeds",i](around:${radiusMeters},${lat},${lng}););out center 15;`;
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": "MeKisanOS/1.0 (agricultural advisory app)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const elements = Array.isArray(data?.elements) ? data.elements : [];
      const seen = new Set();
      const results = [];

      for (const el of elements) {
        const tags = el.tags || {};
        const name = String(tags.name || "").trim();
        const elLat = el.lat ?? el.center?.lat;
        const elLng = el.lon ?? el.center?.lon;
        if (!name || !isValidCoords(Number(elLat), Number(elLng))) continue;

        const key = `${name.toLowerCase()}:${Number(elLat).toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const dist = haversineKm(lat, lng, Number(elLat), Number(elLng));
        const phone = normalizeIndianPhone(tags.phone || tags["contact:phone"] || "");
        const village =
          tags["addr:village"] ||
          tags["addr:town"] ||
          tags["addr:city"] ||
          tags["addr:suburb"] ||
          tags["addr:district"] ||
          "OpenStreetMap";

        results.push({
          id: `osm-${el.type}-${el.id}`,
          shop_name: name,
          owner_name: "",
          phone,
          whatsapp: phone,
          address: tags["addr:full"] || tags["addr:street"] || village,
          village,
          taluka: "",
          district: tags["addr:district"] || "",
          lat: Number(elLat),
          lng: Number(elLng),
          distanceKm: dist,
          license_no: "",
          verified: false,
          isOsmUnverified: true,
          listingNote: "Unverified listing - call to confirm",
          avgRating: null,
          reviewCount: 0,
          products: [],
          source: "OpenStreetMap Overpass API",
          updated_at: new Date().toISOString(),
        });
      }
      return results;
    } catch {
      continue;
    }
  }
  return [];
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shops-get", max: 30 });
  if (!limit.allowed) return limit.response;

  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat") !== null ? Number(searchParams.get("lat")) : NaN;
  const lng = searchParams.get("lng") !== null ? Number(searchParams.get("lng")) : NaN;
  const radiusKm = Math.min(200, Math.max(1, Number(searchParams.get("radiusKm") || 50)));
  const includeOsm = searchParams.get("includeOsm") !== "false";
  const ownerOnly = searchParams.get("ownerOnly") === "true";
  const technicalFilter = (searchParams.get("technicalNames") || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const supabase = getSupabaseAdminClient();
  const { user } = await getAuthUserFromRequest(request);

  let dbShops = [];
  let supabaseMissing = false;

  if (!supabase) {
    supabaseMissing = true;
  } else {
    const buildQuery = (withExtendedCols) => {
      const shopCols = withExtendedCols
        ? `id, owner_user_id, shop_type, shop_name, owner_name, phone, whatsapp, address, village, taluka, district, lat, lng, license_no, gst_number, allow_self_delivery, seller_rejection_count, accepted_merchant_terms, kyc_status, kyc_rejection_reason, aadhaar_doc_url, license_doc_url, gst_doc_url, shop_front_photo_url, kyc_submitted_at, kyc_verified_at, kyc_consent_accepted, kyc_doc_errors, kyc_auto_check, kyc_verified_docs, verified, created_at`
        : `id, owner_user_id, shop_name, owner_name, phone, whatsapp, address, village, taluka, district, lat, lng, license_no, verified, created_at`;
      const prodCols = withExtendedCols
        ? `id, name, technical_name, type, category, pack_size, banned`
        : `id, name, technical_name, type, pack_size, banned`;
      let q = supabase
        .from("agro_shops")
        .select(
          `
          ${shopCols},
          shop_products (
            id, price, in_stock, updated_at,
            products ( ${prodCols} )
          ),
          shop_reviews ( rating )
        `
        )
        .order("created_at", { ascending: false })
        .limit(100);
      if (ownerOnly && user) {
        q = q.eq("owner_user_id", user.id);
      }
      return q;
    };

    const [firstAttempt, photoMap] = await Promise.all([
      buildQuery(true),
      loadAllEntityPhotos(supabase),
    ]);
    let { data, error } = firstAttempt;
    if (error && /shop_type|category|gst_number|allow_self_delivery|seller_rejection_count|accepted_merchant_terms|kyc_status|aadhaar_doc_url|license_doc_url|gst_doc_url|shop_front_photo_url|kyc_rejection_reason|kyc_submitted_at|kyc_verified_at|kyc_consent_accepted|kyc_doc_errors|kyc_auto_check|kyc_verified_docs/i.test(error.message || "")) {
      const fallback = await buildQuery(false);
      data = fallback.data;
      error = fallback.error;
    }
    if (error) {
      return NextResponse.json(
        { error: "Failed to load shops from Supabase", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    dbShops = (data || [])
      .map((shop) => {
        const dist = isValidCoords(lat, lng)
          ? haversineKm(lat, lng, Number(shop.lat), Number(shop.lng))
          : null;
        const storedPhotos =
          Array.isArray(shop.photos) && shop.photos.length > 0
            ? shop.photos
            : photoMap[`shop:${shop.id}`] || [];

        const reviews = Array.isArray(shop.shop_reviews) ? shop.shop_reviews : [];
        const reviewCount = reviews.length;
        const avgRating =
          reviewCount > 0
            ? Number(
                (
                  reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviewCount
                ).toFixed(1)
              )
            : null;

        const remedyTokens = extractRemedyTokens(technicalFilter);
        const shopProducts = (Array.isArray(shop.shop_products) ? shop.shop_products : [])
          .filter((sp) => sp.products && !sp.products.banned && !isBannedPesticide(sp.products.technical_name))
          .map((sp) => {
            const techLower = `${sp.products.technical_name || ""} ${sp.products.name || ""}`.toLowerCase();
            const matchesScan =
              technicalFilter.length > 0 &&
              (technicalFilter.some((tf) => techLower.includes(tf)) ||
                remedyTokens.some((tok) => techLower.includes(tok)));
            return {
              id: sp.id,
              product_id: sp.products.id,
              name: sp.products.name,
              technical_name: sp.products.technical_name,
              type: sp.products.type,
              category: inferProductCategory(sp.products),
              pack_size: sp.products.pack_size,
              price: Number(sp.price),
              in_stock: Boolean(sp.in_stock),
              updated_at: sp.updated_at,
              matchesScan,
              photo: photoMap[`shop-product:${sp.id}`]?.[0] || "",
            };
          });

        const resolvedShopType = inferShopType({ ...shop, products: shopProducts });
        const kycFallbackArr = Array.isArray(photoMap[`shop-kyc-docs:${shop.id}`])
          ? photoMap[`shop-kyc-docs:${shop.id}`]
          : [];
        const aadhaarDocUrl = shop.aadhaar_doc_url || kycFallbackArr[0] || null;
        const licenseDocUrl = shop.license_doc_url || kycFallbackArr[1] || null;
        const gstDocUrl = shop.gst_doc_url || kycFallbackArr[2] || null;
        const shopFrontPhotoUrl = shop.shop_front_photo_url || kycFallbackArr[3] || null;
        const hasUploadedDocs = Boolean(aadhaarDocUrl || licenseDocUrl || gstDocUrl || shopFrontPhotoUrl);
        const kycStatus = shop.verified
          ? "verified"
          : shop.kyc_status && String(shop.kyc_status).toLowerCase() !== "pending"
          ? String(shop.kyc_status).toLowerCase()
          : hasUploadedDocs
          ? "submitted"
          : "pending";

        return {
          id: shop.id,
          owner_user_id: shop.owner_user_id,
          shop_type: resolvedShopType,
          shop_name: shop.shop_name,
          owner_name: shop.owner_name,
          phone: shop.phone,
          whatsapp: shop.whatsapp || shop.phone,
          address: shop.address,
          village: shop.village,
          taluka: shop.taluka,
          district: shop.district,
          lat: Number(shop.lat),
          lng: Number(shop.lng),
          distanceKm: dist,
          license_no: shop.license_no,
          gst_number: shop.gst_number || "",
          allow_self_delivery: Boolean(shop.allow_self_delivery),
          seller_rejection_count: Number(shop.seller_rejection_count || 0),
          accepted_merchant_terms: Boolean(shop.accepted_merchant_terms),
          kyc_status: kycStatus,
          kyc_rejection_reason: shop.kyc_rejection_reason || null,
          aadhaar_doc_url: aadhaarDocUrl,
          license_doc_url: licenseDocUrl,
          gst_doc_url: gstDocUrl,
          shop_front_photo_url: shopFrontPhotoUrl,
          kyc_submitted_at: shop.kyc_submitted_at || null,
          kyc_verified_at: shop.kyc_verified_at || null,
          kyc_consent_accepted: Boolean(shop.kyc_consent_accepted),
          kyc_doc_errors:
            shop.kyc_doc_errors && typeof shop.kyc_doc_errors === "object"
              ? shop.kyc_doc_errors
              : {},
          kyc_auto_check:
            shop.kyc_auto_check && typeof shop.kyc_auto_check === "object"
              ? shop.kyc_auto_check
              : {},
          kyc_verified_docs: Array.isArray(shop.kyc_verified_docs)
            ? shop.kyc_verified_docs
            : [],
          verified: Boolean(shop.verified),
          isOsmUnverified: false,
          listingNote: shop.verified ? "Verified Shop" : "Pending Admin Verification",
          avgRating,
          reviewCount,
          products: shopProducts,
          photos: storedPhotos,
          source: "Supabase Agro Directory",
          updated_at: shop.created_at,
        };
      })
      .filter(
        (s) =>
          (ownerOnly && user && s.owner_user_id === user.id) ||
          (isValidCoords(Number(s.lat), Number(s.lng)) &&
            (s.distanceKm === null || s.distanceKm <= radiusKm))
      );
  }

  let osmShops = [];
  if (includeOsm && !ownerOnly && isValidCoords(lat, lng)) {
    osmShops = await fetchOsmNearbyShops(lat, lng, Math.min(radiusKm, 25) * 1000);
  }

  const combined = [...dbShops, ...osmShops].sort((a, b) => {
    if (a.distanceKm === null && b.distanceKm === null) return 0;
    if (a.distanceKm === null) return 1;
    if (b.distanceKm === null) return -1;
    return a.distanceKm - b.distanceKm;
  });

  return NextResponse.json({
    source: osmShops.length > 0 ? "Supabase + OpenStreetMap Overpass" : "Supabase Agro Directory",
    updated_at: new Date().toISOString(),
    supabaseConfigured: !supabaseMissing,
    count: combined.length,
    shops: combined,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shops-post", max: 10 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Krushi Seva Kendra registration");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Login with live GPS verification is required before registering a shop.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }
  const sellerBlock = await checkAccountSuspension({ supabase, user });
  if (sellerBlock.blocked) return sellerBlock.response;

  const quota = await checkSellerListingQuota(supabase, user.id, 2);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: "Maximum 2 entities (Shops + Machinery/Services combined) allowed per user.",
        code: "LIMIT_REACHED",
      },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const shop_type = body?.shop_type === "nursery" ? "nursery" : "agro_shop";
    const shop_name = String(body?.shop_name || "").trim();
    const owner_name = String(body?.owner_name || "").trim();
    const phone = normalizeIndianPhone(body?.phone);
    const whatsapp = normalizeIndianPhone(body?.whatsapp || body?.phone) || phone;
    const address = String(body?.address || "").trim();
    const village = String(body?.village || "").trim();
    const taluka = String(body?.taluka || "").trim();
    const district = String(body?.district || "").trim();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const rawLicense = String(body?.license_no || "").trim();
    const gst_number = String(body?.gst_number || "").trim().toUpperCase();
    const allow_self_delivery = Boolean(body?.allow_self_delivery);
    const accepted_merchant_terms = Boolean(body?.accepted_merchant_terms);
    const device_fingerprint_id =
      String(body?.device_fingerprint_id || request.headers.get("x-device-id") || "").trim() ||
      null;
    const license_no =
      rawLicense ||
      gst_number ||
      (shop_type === "nursery" ? `NURSERY-${Date.now().toString(36).toUpperCase().slice(-5)}` : "");

    if (!shop_name || !owner_name || !phone || !village || !license_no) {
      return NextResponse.json(
        {
          error:
            shop_type === "nursery"
              ? "shop_name, owner_name, valid 10-digit phone, and village are required."
              : "shop_name, owner_name, valid 10-digit phone, village, and GST / Krushi Kendra license_no are required.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    if (!isValidGstOrAgroLicense(gst_number || license_no, shop_type)) {
      return NextResponse.json(
        {
          error:
            "Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5) or Krushi Kendra License No (6-25 alphanumeric chars).",
          code: "INVALID_GST_OR_LICENSE",
        },
        { status: 400 }
      );
    }

    if (!accepted_merchant_terms) {
      return NextResponse.json(
        {
          error:
            "You must accept the Merchant Anti-Poaching, Price Parity & Rejection Penalty Terms & Conditions.",
          code: "MERCHANT_TERMS_REQUIRED",
        },
        { status: 400 }
      );
    }

    const rawKycDocsInput =
      body?.kyc_docs && typeof body.kyc_docs === "object" ? body.kyc_docs : null;
    if (rawKycDocsInput && body?.kyc_consent_accepted !== true) {
      return NextResponse.json(
        {
          error:
            "Please accept the KYC Document Safety & Legal Proof Warning before submitting documents.",
          code: "KYC_CONSENT_REQUIRED",
        },
        { status: 400 }
      );
    }
    if (rawKycDocsInput) {
      const preCheck = await verifySellerKycDocuments({
        supabase,
        userId: user.id,
        shopType: shop_type,
        licenseNo: license_no,
        gstNumber: gst_number,
        deviceFingerprintId: device_fingerprint_id,
        docs: rawKycDocsInput,
      });
      if (!preCheck.passed) {
        return NextResponse.json(
          {
            error: preCheck.summary,
            code: "KYC_AUTO_VERIFY_FAILED",
            docErrors: preCheck.docErrors,
            autoVerify: preCheck,
          },
          { status: 422 }
        );
      }
    }

    if (!isValidCoords(lat, lng) || body?.gps_captured !== true) {
      return NextResponse.json(
        {
          error: "Compulsory Live GPS Location required: Capture your Shop GPS location using the GPS button before listing.",
          code: "GPS_LOCATION_REQUIRED",
        },
        { status: 400 }
      );
    }

    const rawProducts = Array.isArray(body?.products) ? body.products : [];
    for (const item of rawProducts) {
      const pVal = Number(item?.price);
      if (!Number.isFinite(pVal) || pVal <= 0) {
        return NextResponse.json(
          { error: "Every listed product must have a valid price greater than ₹0.", code: "VALIDATION_ERROR" },
          { status: 400 }
        );
      }
      if (isBannedPesticide(item?.name) || isBannedPesticide(item?.technical_name)) {
        return NextResponse.json(
          {
            error: "Banned pesticides in India cannot be listed in shop inventory.",
            code: "BANNED_PESTICIDE",
          },
          { status: 400 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    const insertShopPayload = {
      owner_user_id: user?.id || null,
      shop_type,
      shop_name,
      owner_name,
      phone,
      whatsapp,
      address: address || village,
      village,
      taluka,
      district: district || village,
      lat,
      lng,
      license_no,
      gst_number: gst_number || null,
      allow_self_delivery,
      accepted_merchant_terms: true,
      accepted_merchant_terms_at: nowIso,
      device_fingerprint_id,
      verified: false,
    };

    let { data, error } = await supabase
      .from("agro_shops")
      .insert(insertShopPayload)
      .select()
      .single();

    if (
      error &&
      /shop_type|gst_number|allow_self_delivery|accepted_merchant_terms|device_fingerprint_id/i.test(
        error.message || ""
      )
    ) {
      const {
        shop_type: _s,
        gst_number: _g,
        allow_self_delivery: _a,
        accepted_merchant_terms: _t,
        accepted_merchant_terms_at: _ta,
        device_fingerprint_id: _d,
        ...fallbackPayload
      } = insertShopPayload;
      const retry = await supabase
        .from("agro_shops")
        .insert(fallbackPayload)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json(
        { error: "Failed to register shop", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    if (user?.id) {
      await syncUserSecurityProfile(supabase, {
        userId: user.id,
        phone,
        email: user.email || null,
        deviceId: device_fingerprint_id,
        sellerTermsAccepted: true,
      });
    }

    let referralClaimResult = null;
    let referralWarning = null;
    const optionalReferralCode = String(body?.referral_code || "").trim();
    if (optionalReferralCode && user) {
      const refRes = await claimReferralCodeForRole(supabase, {
        user,
        role: "seller",
        rawCode: optionalReferralCode,
        shopId: data.id,
        deviceId: device_fingerprint_id,
        phone,
        email: user.email || null,
      });
      if (refRes.ok) {
        referralClaimResult = refRes.claim;
      } else {
        referralWarning = refRes.error || "Referral code could not be applied.";
      }
    }

    const savedProducts = [];
    for (const item of rawProducts) {
      const price = Number(item?.price);
      if (!Number.isFinite(price) || price <= 0) continue;

      let productId = String(item?.product_id || "").trim();
      if (productId.startsWith("preset:")) {
        const preset = CATALOG_PRESETS.find((p) => p.id === productId);
        if (!preset) continue;
        let up = await supabase
          .from("products")
          .upsert(
            {
              name: preset.name,
              technical_name: preset.technical_name,
              type: preset.type,
              category: preset.category,
              pack_size: preset.pack_size,
              banned: false,
            },
            { onConflict: "technical_name" }
          )
          .select()
          .single();
        if (up.error && /category/i.test(up.error.message || "")) {
          const fallbackPresetTech =
            preset.category === "vet" && !String(preset.technical_name || "").toLowerCase().includes("[vet]")
              ? `[VET] ${preset.technical_name}`
              : preset.technical_name;
          up = await supabase
            .from("products")
            .upsert(
              {
                name: preset.name,
                technical_name: fallbackPresetTech,
                type: preset.type,
                pack_size: preset.pack_size,
                banned: false,
              },
              { onConflict: "technical_name" }
            )
            .select()
            .single();
        }
        if (!up.data?.id) continue;
        productId = up.data.id;
      } else if (!productId) {
        const pname = String(item?.name || "").trim();
        const pcat = normalizeCategoryId(item?.category || item?.type || (shop_type === "nursery" ? "nursery" : "medicine"));
        const ptype =
          item?.type === "organic" || PRODUCT_CATEGORY_META[pcat]?.dbType === "organic"
            ? "organic"
            : "chemical";
        const pack = String(item?.pack_size || "").trim() || "1 Unit";
        const catTag = PRODUCT_CATEGORY_META[pcat]?.labels?.en || pcat;
        const tech = String(item?.technical_name || "").trim() || `${pname} - ${catTag}`;
        if (!pname) continue;

        let up = await supabase
          .from("products")
          .upsert(
            { name: pname, technical_name: tech, type: ptype, category: pcat, pack_size: pack, banned: false },
            { onConflict: "technical_name" }
          )
          .select()
          .single();
        if (up.error && /category/i.test(up.error.message || "")) {
          const fallbackCustomTech =
            pcat === "vet" && !String(tech || "").toLowerCase().includes("[vet]")
              ? `[VET] ${tech}`
              : tech;
          up = await supabase
            .from("products")
            .upsert(
              { name: pname, technical_name: fallbackCustomTech, type: ptype, pack_size: pack, banned: false },
              { onConflict: "technical_name" }
            )
            .select()
            .single();
        }
        if (!up.data?.id) continue;
        productId = up.data.id;
      }

      const { data: spRow } = await supabase
        .from("shop_products")
        .upsert(
          {
            shop_id: data.id,
            product_id: productId,
            price,
            in_stock: item?.in_stock !== false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "shop_id,product_id" }
        )
        .select("*, products(*)")
        .single();

      if (spRow) {
        let itemPhoto = "";
        if (typeof item?.photo === "string" && item.photo.trim()) {
          const uploaded = await uploadAndSaveEntityPhotos(
            supabase,
            `shop-product:${spRow.id}`,
            [item.photo]
          );
          itemPhoto = uploaded[0] || "";
        }
        savedProducts.push({
          ...spRow,
          products: spRow.products
            ? { ...spRow.products, category: inferProductCategory(spRow.products) }
            : spRow.products,
          photo: itemPhoto,
        });
      }
    }

    const rawShopPhotos = Array.isArray(body?.photos) ? body.photos : [];
    const savedShopPhotos =
      rawShopPhotos.length > 0
        ? await uploadAndSaveEntityPhotos(supabase, `shop:${data.id}`, rawShopPhotos)
        : [];

    const rawKycDocs =
      body?.kyc_docs && typeof body.kyc_docs === "object" ? body.kyc_docs : null;
    let kycDocUrls = {
      aadhaar_doc_url: null,
      license_doc_url: null,
      gst_doc_url: null,
      shop_front_photo_url: null,
    };
    let finalKycStatus = "pending";
    let autoVerifyMeta = {};
    if (rawKycDocs) {
      kycDocUrls = await uploadSellerKycDocuments(supabase, data.id, rawKycDocs);
      autoVerifyMeta = await verifySellerKycDocuments({
        supabase,
        userId: user.id,
        shopId: data.id,
        shopType: shop_type,
        licenseNo: license_no,
        gstNumber: gst_number,
        deviceFingerprintId: device_fingerprint_id,
        docs: kycDocUrls,
      });
      const hasCoreDocs = Boolean(
        kycDocUrls.aadhaar_doc_url && kycDocUrls.license_doc_url
      );
      finalKycStatus = hasCoreDocs ? "submitted" : "pending";
      try {
        await supabase
          .from("agro_shops")
          .update({
            ...kycDocUrls,
            kyc_status: finalKycStatus,
            kyc_submitted_at: hasCoreDocs ? nowIso : null,
            kyc_consent_accepted: Boolean(body?.kyc_consent_accepted),
            kyc_consent_accepted_at: body?.kyc_consent_accepted ? nowIso : null,
            kyc_doc_errors: {},
            kyc_auto_check: autoVerifyMeta,
          })
          .eq("id", data.id);
      } catch {
        // Fallback already stored in photoMap shop-kyc-docs
      }

      if (hasCoreDocs) {
        await sendSellerAppNotification(supabase, {
          target_user_id: user.id,
          title: "KYC Documents Auto-Verified ✓",
          message: `${shop_name}: Documents passed automated checks and are queued for Admin View-Only approval.`,
          badge: "KYC_SUBMITTED",
          action_route: "/seller",
          cta_label: "View Seller Status",
        });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        source: "Supabase Agro Directory",
        updated_at: data.created_at,
        referralClaim: referralClaimResult,
        referralWarning,
        shop: {
          ...data,
          ...kycDocUrls,
          kyc_status: finalKycStatus,
          kyc_doc_errors: {},
          kyc_auto_check: autoVerifyMeta,
          shop_type: inferShopType({ ...data, shop_type }),
          avgRating: null,
          reviewCount: 0,
          products: savedProducts,
          photos: savedShopPhotos,
          isOsmUnverified: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "Invalid shop registration payload",
        code: "BAD_REQUEST",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shops-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Shop updates");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required to update shop details.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Shop id required", code: "VALIDATION_ERROR" }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("agro_shops")
      .select("*")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Shop not found", code: "NOT_FOUND" }, { status: 404 });
    }
    if (existing.owner_user_id && existing.owner_user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    // Handle Seller KYC Document Upload / Submission with Consent + Auto-Verification
    const rawKycDocs =
      body?.kyc_docs && typeof body.kyc_docs === "object" ? body.kyc_docs : null;
    let uploadedKyc = null;
    let kycAutoResult = null;
    if (body?.action === "submit_kyc_docs" || rawKycDocs) {
      if (body?.kyc_consent_accepted !== true) {
        return NextResponse.json(
          {
            error:
              "Please tick the KYC Document Safety & Legal Proof consent box before submitting documents.",
            code: "KYC_CONSENT_REQUIRED",
          },
          { status: 400 }
        );
      }
      uploadedKyc = await uploadSellerKycDocuments(supabase, id, rawKycDocs || {}, {
        aadhaar_doc_url: existing.aadhaar_doc_url,
        license_doc_url: existing.license_doc_url,
        gst_doc_url: existing.gst_doc_url,
        shop_front_photo_url: existing.shop_front_photo_url,
      });
      kycAutoResult = await verifySellerKycDocuments({
        supabase,
        userId: user.id,
        shopId: id,
        shopType: body?.shop_type || existing.shop_type || "agro_shop",
        licenseNo: body?.license_no || existing.license_no || "",
        gstNumber: body?.gst_number || existing.gst_number || "",
        deviceFingerprintId:
          String(body?.device_fingerprint_id || request.headers.get("x-device-id") || "").trim() ||
          existing.device_fingerprint_id ||
          null,
        docs: uploadedKyc,
      });

      if (!kycAutoResult.passed) {
        try {
          await supabase
            .from("agro_shops")
            .update({
              ...uploadedKyc,
              kyc_status: "rejected",
              kyc_rejection_reason: kycAutoResult.summary,
              kyc_doc_errors: kycAutoResult.docErrors,
              kyc_auto_check: kycAutoResult,
              verified: false,
            })
            .eq("id", id);
        } catch {}

        await sendSellerAppNotification(supabase, {
          target_user_id: user.id,
          title: "KYC Verification Issue Detected ❌",
          message: kycAutoResult.summary,
          badge: "KYC_REJECTED",
          action_route: "/seller",
          cta_label: "Fix Documents",
          metadata: { shopId: id, docErrors: kycAutoResult.docErrors },
        });

        return NextResponse.json(
          {
            error: kycAutoResult.summary,
            code: "KYC_AUTO_VERIFY_FAILED",
            docErrors: kycAutoResult.docErrors,
            autoVerify: kycAutoResult,
          },
          { status: 422 }
        );
      }
    }

    if (!existing.verified && typeof body?.allow_self_delivery === "boolean" && !uploadedKyc) {
      return NextResponse.json(
        {
          error: "Seller operational toggles are disabled until Admin approves your uploaded KYC documents.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }

    const updates = {};
    if (uploadedKyc) {
      updates.aadhaar_doc_url = uploadedKyc.aadhaar_doc_url;
      updates.license_doc_url = uploadedKyc.license_doc_url;
      updates.gst_doc_url = uploadedKyc.gst_doc_url;
      updates.shop_front_photo_url = uploadedKyc.shop_front_photo_url;
      updates.kyc_submitted_at = new Date().toISOString();
      updates.kyc_consent_accepted = true;
      updates.kyc_consent_accepted_at = new Date().toISOString();
      updates.kyc_doc_errors = {};
      updates.kyc_auto_check = kycAutoResult || {};
      if (!existing.verified) {
        updates.kyc_status = "submitted";
        updates.kyc_rejection_reason = null;
      }
    }
    if (body?.shop_type === "nursery" || body?.shop_type === "agro_shop") updates.shop_type = body.shop_type;
    if (typeof body?.shop_name === "string" && body.shop_name.trim()) updates.shop_name = body.shop_name.trim();
    if (typeof body?.owner_name === "string" && body.owner_name.trim()) updates.owner_name = body.owner_name.trim();
    if (body?.phone) {
      const p10 = normalizeIndianPhone(body.phone);
      if (!p10) return NextResponse.json({ error: "Valid 10-digit phone required", code: "VALIDATION_ERROR" }, { status: 400 });
      updates.phone = p10;
    }
    if (body?.whatsapp !== undefined) {
      const wa = normalizeIndianPhone(body.whatsapp || updates.phone || existing.phone);
      if (wa) updates.whatsapp = wa;
    }
    if (typeof body?.address === "string") updates.address = body.address.trim() || existing.address;
    if (typeof body?.village === "string" && body.village.trim()) updates.village = body.village.trim();
    if (typeof body?.taluka === "string") updates.taluka = body.taluka.trim();
    if (typeof body?.district === "string") updates.district = body.district.trim();
    if (typeof body?.license_no === "string" && body.license_no.trim()) updates.license_no = body.license_no.trim();
    if (typeof body?.gst_number === "string") updates.gst_number = body.gst_number.trim().toUpperCase() || null;
    if (typeof body?.allow_self_delivery === "boolean") updates.allow_self_delivery = body.allow_self_delivery;
    if (body?.accepted_merchant_terms === true) {
      updates.accepted_merchant_terms = true;
      updates.accepted_merchant_terms_at = new Date().toISOString();
    }
    const deviceFp = String(body?.device_fingerprint_id || request.headers.get("x-device-id") || "").trim();
    if (deviceFp) updates.device_fingerprint_id = deviceFp;
    const effectiveType = updates.shop_type || existing.shop_type || "agro_shop";
    if ((updates.gst_number || updates.license_no) && !isValidGstOrAgroLicense(updates.gst_number || updates.license_no, effectiveType)) {
      return NextResponse.json(
        { error: "Invalid GSTIN or Krushi Kendra license number format.", code: "INVALID_GST_OR_LICENSE" },
        { status: 400 }
      );
    }
    if (body?.lat !== undefined && body?.lng !== undefined && isValidCoords(Number(body.lat), Number(body.lng))) {
      updates.lat = Number(body.lat);
      updates.lng = Number(body.lng);
    } else if (!isValidCoords(Number(existing.lat), Number(existing.lng))) {
      return NextResponse.json(
        { error: "Valid Live GPS location is required for your shop listing.", code: "GPS_LOCATION_REQUIRED" },
        { status: 400 }
      );
    }

    let updatedShop = existing;
    if (Object.keys(updates).length > 0) {
      let { data, error } = await supabase
        .from("agro_shops")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (
        error &&
        /shop_type|gst_number|allow_self_delivery|accepted_merchant_terms|device_fingerprint_id|kyc_status|aadhaar_doc_url|license_doc_url|gst_doc_url|shop_front_photo_url|kyc_submitted_at|kyc_rejection_reason|kyc_consent_accepted|kyc_doc_errors|kyc_auto_check/i.test(
          error.message || ""
        )
      ) {
        const {
          shop_type: _s,
          gst_number: _g,
          allow_self_delivery: _a,
          accepted_merchant_terms: _t,
          accepted_merchant_terms_at: _ta,
          device_fingerprint_id: _d,
          aadhaar_doc_url: _ad,
          license_doc_url: _ld,
          gst_doc_url: _gd,
          shop_front_photo_url: _sf,
          kyc_status: _ks,
          kyc_submitted_at: _kst,
          kyc_rejection_reason: _kr,
          kyc_consent_accepted: _kca,
          kyc_consent_accepted_at: _kcat,
          kyc_doc_errors: _kde,
          kyc_auto_check: _kac,
          ...fallbackUpdates
        } = updates;
        if (Object.keys(fallbackUpdates).length > 0) {
          const retry = await supabase
            .from("agro_shops")
            .update(fallbackUpdates)
            .eq("id", id)
            .select()
            .single();
          data = retry.data;
          error = retry.error;
        } else {
          data = existing;
          error = null;
        }
      }
      if (error) {
        return NextResponse.json(
          { error: "Failed to update shop", code: "DB_ERROR", details: error.message },
          { status: 500 }
        );
      }
      updatedShop = data;
    }

    if (user?.id) {
      await syncUserSecurityProfile(supabase, {
        userId: user.id,
        phone: updates.phone || existing.phone,
        email: user.email || null,
        deviceId: deviceFp || null,
        sellerTermsAccepted: Boolean(updates.accepted_merchant_terms),
      });
    }

    let savedPhotos;
    if (Array.isArray(body?.photos)) {
      savedPhotos = await uploadAndSaveEntityPhotos(supabase, `shop:${id}`, body.photos);
    } else {
      const map = await loadAllEntityPhotos(supabase);
      savedPhotos = map[`shop:${id}`] || [];
    }

    if (uploadedKyc) {
      await sendSellerAppNotification(supabase, {
        target_user_id: user.id,
        title: "KYC Documents Auto-Verified ✓",
        message: `${updatedShop.shop_name || "Your Shop"} passed automated verification and is queued for Admin View-Only Approval.`,
        badge: "KYC_SUBMITTED",
        action_route: "/seller",
        cta_label: "Open Seller Hub",
      });
    }

    return NextResponse.json({
      ok: true,
      autoVerify: kycAutoResult,
      shop: {
        ...updatedShop,
        shop_type: inferShopType(updatedShop),
        photos: savedPhotos,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid shop update payload", details: String(err) },
      { status: 400 }
    );
  }
}
