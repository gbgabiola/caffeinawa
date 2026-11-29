import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE_SETTINGS } from "@caffeinawa/types";
import { SiteSettingsProvider, useSiteSettings } from "./SiteSettingsProvider";
import { getSiteSettings } from "./site.api";
vi.mock("./site.api", () => ({ getSiteSettings: vi.fn() }));
function Content() {
  const { settings, publish } = useSiteSettings();
  return (
    <>
      <p>{settings.location}</p>
      <button
        onClick={() =>
          publish({
            ...DEFAULT_SITE_SETTINGS,
            location: "Updated location",
            revision: 1,
          })
        }
      >
        Save
      </button>
    </>
  );
}
beforeEach(() => {
  localStorage.clear();
});
describe("public site settings", () => {
  it("keeps usable defaults if loading fails", async () => {
    vi.mocked(getSiteSettings).mockRejectedValue(new Error("Offline"));
    render(
      <SiteSettingsProvider>
        <Content />
      </SiteSettingsProvider>,
    );
    await waitFor(() => expect(getSiteSettings).toHaveBeenCalled());
    expect(
      screen.getByText(DEFAULT_SITE_SETTINGS.location),
    ).toBeInTheDocument();
  });
  it("does not replace a committed save with an older pending read", async () => {
    let resolve!: (value: typeof DEFAULT_SITE_SETTINGS) => void;
    vi.mocked(getSiteSettings).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    render(
      <SiteSettingsProvider>
        <Content />
      </SiteSettingsProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await act(async () => {
      resolve({ ...DEFAULT_SITE_SETTINGS, location: "Old location" });
    });
    expect(screen.getByText("Updated location")).toBeInTheDocument();
    expect(screen.queryByText("Old location")).not.toBeInTheDocument();
  });
  it("refreshes public content after a cross-tab save", async () => {
    vi.mocked(getSiteSettings).mockResolvedValue({ ...DEFAULT_SITE_SETTINGS });
    render(
      <SiteSettingsProvider>
        <Content />
      </SiteSettingsProvider>,
    );
    await waitFor(() => expect(getSiteSettings).toHaveBeenCalledTimes(1));
    vi.mocked(getSiteSettings).mockResolvedValue({
      ...DEFAULT_SITE_SETTINGS,
      location: "Another tab",
    });
    fireEvent(
      window,
      new StorageEvent("storage", { key: "caffeinawa_site_changed" }),
    );
    expect(await screen.findByText("Another tab")).toBeInTheDocument();
  });
});
