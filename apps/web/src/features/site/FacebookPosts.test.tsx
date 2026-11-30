import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE_SETTINGS } from "@caffeinawa/types";
import FacebookPosts from "./FacebookPosts";
const mocks = vi.hoisted(() => ({ settings: {} }));
vi.mock("./SiteSettingsProvider", () => ({ useSiteSettings: () => mocks }));
vi.mock("next/script", () => ({
  default: ({
    onError,
    onReady,
  }: {
    onError: () => void;
    onReady: () => void;
  }) => (
    <>
      <button onClick={onError}>Simulate SDK failure</button>
      <button onClick={onReady}>Simulate SDK ready</button>
    </>
  ),
}));
const urls = [1, 2, 3].map(
  (id) => `https://www.facebook.com/caffeinawa/posts/pfbidExample${id}`,
);
beforeEach(() => {
  mocks.settings = { ...DEFAULT_SITE_SETTINGS };
});
afterEach(() => vi.unstubAllGlobals());
describe("Home Facebook posts", () => {
  it("uses the video plugin for a reel without autoplay and keeps its direct link", () => {
    const url = "https://www.facebook.com/reel/2782273368802207/";
    mocks.settings = { ...DEFAULT_SITE_SETTINGS, facebookPostUrl1: url };
    render(<FacebookPosts />);
    const article = screen.getByRole("article", { name: "Facebook post 1" });
    expect(article.querySelector(".fb-video")).toHaveAttribute(
      "data-href",
      url,
    );
    expect(article.querySelector(".fb-video")).toHaveAttribute(
      "data-autoplay",
      "false",
    );
    expect(article.querySelector(".fb-video")).toHaveAttribute(
      "data-allowfullscreen",
      "true",
    );
    expect(
      screen.getByRole("link", { name: /Watch video 1 on Facebook/ }),
    ).toHaveAttribute("href", url);
  });
  it("parses posts after SDK readiness and again when the configured posts change", () => {
    const parse = vi.fn();
    vi.stubGlobal("FB", { XFBML: { parse } });
    mocks.settings = { ...DEFAULT_SITE_SETTINGS, facebookPostUrl1: urls[0] };
    const view = render(<FacebookPosts />);
    fireEvent.click(screen.getByRole("button", { name: "Simulate SDK ready" }));
    expect(parse).toHaveBeenCalledTimes(1);
    mocks.settings = { ...DEFAULT_SITE_SETTINGS, facebookPostUrl1: urls[1] };
    view.rerender(<FacebookPosts />);
    expect(parse).toHaveBeenCalledTimes(2);
  });
  it("hides the entire section and third-party SDK when no posts are configured", () => {
    render(<FacebookPosts />);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
  it("displays three selected posts in administrator order with direct fallback links", () => {
    mocks.settings = {
      ...DEFAULT_SITE_SETTINGS,
      facebookPostUrl1: urls[0],
      facebookPostUrl2: urls[1],
      facebookPostUrl3: urls[2],
    };
    render(<FacebookPosts />);
    expect(screen.getAllByRole("article")).toHaveLength(3);
    urls.forEach((url, i) => {
      const article = screen.getByRole("article", {
        name: `Facebook post ${i + 1}`,
      });
      expect(within(article).getByRole("link")).toHaveAttribute("href", url);
      expect(article.querySelector(".fb-post")).toHaveAttribute(
        "data-href",
        url,
      );
      expect(article.querySelector(".fb-post")).toHaveAttribute(
        "data-lazy",
        "true",
      );
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Simulate SDK failure" }),
    );
    expect(
      screen.getByText(/Facebook posts could not load here/),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /View post/ })).toHaveLength(3);
  });
  it("omits duplicates, blanks and unsafe URLs and responds to changed settings", () => {
    mocks.settings = {
      ...DEFAULT_SITE_SETTINGS,
      facebookPostUrl1: urls[0],
      facebookPostUrl2: urls[0],
      facebookPostUrl3: "javascript:alert(1)",
    };
    const view = render(<FacebookPosts />);
    expect(screen.getAllByRole("article")).toHaveLength(1);
    mocks.settings = { ...DEFAULT_SITE_SETTINGS };
    view.rerender(<FacebookPosts />);
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
});
