import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE_SETTINGS } from "@caffeinawa/types";
import { Footer } from "./Footer";
const mocks = vi.hoisted(() => ({ settings: {} }));
vi.mock("@/features/site/SiteSettingsProvider", () => ({
  useSiteSettings: () => mocks,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
describe("Optional social links", () => {
  it("hides icons when no profiles are configured", () => {
    mocks.settings = { ...DEFAULT_SITE_SETTINGS, facebookUrl: "" };
    render(<Footer />);
    expect(
      screen.queryByRole("link", { name: /Caffeinawa on/ }),
    ).not.toBeInTheDocument();
  });
  it("shows each configured profile with an accessible icon link", () => {
    mocks.settings = {
      ...DEFAULT_SITE_SETTINGS,
      instagramUrl: "https://instagram.com/caffeinawa",
      tiktokUrl: "https://www.tiktok.com/@caffeinawa",
      xUrl: "https://x.com/caffeinawa",
    };
    render(<Footer />);
    for (const name of ["Facebook", "Instagram", "TikTok", "X (Twitter)"]) {
      const link = screen.getByRole("link", { name: `Caffeinawa on ${name}` });
      expect(link.querySelector("svg")).not.toBeNull();
      expect(link).toHaveAttribute("href", expect.stringMatching(/^https:/));
    }
  });
});
