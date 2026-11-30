export interface SiteSettings {
  homeTitle: string;
  homeDescription: string;
  heroImageUrl: string;
  footerTagline: string;
  location: string;
  contactEmail: string;
  contactPhone: string;
  openingHours: string;
  facebookUrl: string;
  facebookPostUrl1: string;
  facebookPostUrl2: string;
  facebookPostUrl3: string;
  instagramUrl: string;
  tiktokUrl: string;
  xUrl: string;
  revision: number;
  updatedAt: string | null;
}
export type SiteSettingsInput = Omit<SiteSettings, "updatedAt">;
export const DEFAULT_SITE_SETTINGS: Readonly<SiteSettings> = Object.freeze({
  homeTitle: "Good coffee.\nBetter moments.",
  homeDescription:
    "A little pause. A familiar favorite. Something new to look forward to. Find your next coffee moment with Caffeinawa.",
  heroImageUrl: "/images/menu-hero.png",
  footerTagline: "Handcrafted coffee for your everyday moments.",
  location: "Pampanga, Philippines",
  contactEmail: "caffeinawa@gmail.com",
  contactPhone: "+639175478881",
  openingHours: "",
  facebookUrl: "https://www.facebook.com/caffeinawa",
  facebookPostUrl1: "",
  facebookPostUrl2: "",
  facebookPostUrl3: "",
  instagramUrl: "",
  tiktokUrl: "",
  xUrl: "",
  revision: 0,
  updatedAt: null,
});
