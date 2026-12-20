import { db } from "@/lib/db";

// Two owner switches stored in SiteSetting. Both default to ON, which matches the behaviour before these switches existed.
export const SELLER_PORTAL_SETTING_KEY = "seller.portal";

export type SellerPortalSettings = {
  portalEnabled: boolean;
  submissionsEnabled: boolean;
};

export const DEFAULT_SELLER_PORTAL_SETTINGS: SellerPortalSettings = {
  portalEnabled: true,
  submissionsEnabled: true,
};

export function parseSellerPortalSettings(value: unknown): SellerPortalSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_SELLER_PORTAL_SETTINGS };
  const record = value as Record<string, unknown>;
  return {
    portalEnabled: typeof record.portalEnabled === "boolean" ? record.portalEnabled : true,
    submissionsEnabled: typeof record.submissionsEnabled === "boolean" ? record.submissionsEnabled : true,
  };
}

export async function getSellerPortalSettings(): Promise<SellerPortalSettings> {
  const setting = await db.siteSetting.findUnique({ where: { key: SELLER_PORTAL_SETTING_KEY } });
  return parseSellerPortalSettings(setting?.value);
}
