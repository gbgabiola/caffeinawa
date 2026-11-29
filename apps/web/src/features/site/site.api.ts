import { DEFAULT_SITE_SETTINGS } from "@caffeinawa/types";
import type { SiteSettings, SiteSettingsInput } from "@caffeinawa/types";
import { adminRequest } from "@/lib/api/admin-client";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
export async function getSiteSettings(
  signal?: AbortSignal,
): Promise<SiteSettings> {
  const response = await fetch(`${API_URL}/site/settings`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error("Unable to load site details. Please try again.");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object")
    throw new Error("Invalid site details response.");
  for (const key of Object.keys(DEFAULT_SITE_SETTINGS).filter(
    (k) => !["revision", "updatedAt"].includes(k),
  ))
    if (typeof (data as Record<string, unknown>)[key] !== "string")
      throw new Error("Invalid site details response.");
  const settings = data as SiteSettings;
  if (!Number.isSafeInteger(settings.revision) || settings.revision < 0)
    throw new Error("Invalid site details response.");
  return settings;
}
export const getAdminSiteSettings = (token: string, signal?: AbortSignal) =>
  adminRequest<SiteSettings>(token, "/admin/site/settings", { signal });
export const updateSiteSettings = (token: string, values: SiteSettingsInput) =>
  adminRequest<SiteSettings>(token, "/admin/site/settings", {
    method: "PATCH",
    body: JSON.stringify(values),
  });
