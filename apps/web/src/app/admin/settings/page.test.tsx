import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE_SETTINGS } from "@caffeinawa/types";
import SiteSettingsPage from "./page";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  publish: vi.fn(),
}));
vi.mock("@/components/auth/AuthProvider", () => ({
  useAuth: () => ({ accessToken: "admin-token" }),
}));
vi.mock("@/features/site/SiteSettingsProvider", () => ({
  useSiteSettings: () => ({ publish: mocks.publish }),
}));
vi.mock("@/features/site/site.api", () => ({
  getAdminSiteSettings: mocks.get,
  updateSiteSettings: mocks.update,
}));
beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({ ...DEFAULT_SITE_SETTINGS });
  mocks.update
    .mockReset()
    .mockImplementation(async (_token, input) => ({
      ...input,
      revision: input.revision + 1,
      updatedAt: null,
    }));
  mocks.publish.mockReset();
});
function show() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <SiteSettingsPage />
    </QueryClientProvider>,
  );
}
describe("Admin Facebook posts", () => {
  it("saves three optional post links with the current revision", async () => {
    show();
    const user = userEvent.setup();
    const first = await screen.findByLabelText("Facebook post 1 (newest)");
    expect(first).not.toBeRequired();
    // Admins paste post links; pasting also avoids ~150 simulated keystrokes.
    async function paste(label: string, url: string) {
      await user.click(screen.getByLabelText(label));
      await user.paste(url);
    }
    await paste(
      "Facebook post 1 (newest)",
      "https://www.facebook.com/caffeinawa/posts/pfbidNewest",
    );
    await paste(
      "Facebook post 2",
      "https://www.facebook.com/caffeinawa/posts/pfbidSecond",
    );
    await paste(
      "Facebook post 3",
      "https://www.facebook.com/caffeinawa/posts/pfbidThird",
    );
    await user.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(
        "admin-token",
        expect.objectContaining({
          revision: 0,
          facebookPostUrl1:
            "https://www.facebook.com/caffeinawa/posts/pfbidNewest",
          facebookPostUrl2:
            "https://www.facebook.com/caffeinawa/posts/pfbidSecond",
          facebookPostUrl3:
            "https://www.facebook.com/caffeinawa/posts/pfbidThird",
        }),
      ),
    );
    expect(mocks.publish).toHaveBeenCalled();
  });
  it("can clear a post without losing unrelated site details", async () => {
    mocks.get.mockResolvedValue({
      ...DEFAULT_SITE_SETTINGS,
      facebookPostUrl1: "https://www.facebook.com/caffeinawa/posts/pfbidOld",
    });
    show();
    const user = userEvent.setup();
    await user.clear(await screen.findByLabelText("Facebook post 1 (newest)"));
    await user.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(
        "admin-token",
        expect.objectContaining({
          facebookPostUrl1: "",
          homeTitle: DEFAULT_SITE_SETTINGS.homeTitle,
          facebookUrl: DEFAULT_SITE_SETTINGS.facebookUrl,
        }),
      ),
    );
  });
});
