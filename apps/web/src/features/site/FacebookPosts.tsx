"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { isFacebookPostUrl } from "@caffeinawa/types";
import { useSiteSettings } from "./SiteSettingsProvider";

export default function FacebookPosts() {
  const { settings } = useSiteSettings();
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const posts = [
    ...new Set(
      [
        settings.facebookPostUrl1,
        settings.facebookPostUrl2,
        settings.facebookPostUrl3,
      ].filter(isFacebookPostUrl),
    ),
  ];
  const postKey = posts.join("\n");

  useEffect(() => {
    if (!ready || !container.current) return;
    const facebook = (
      window as Window & {
        FB?: { XFBML?: { parse: (element: HTMLElement) => void } };
      }
    ).FB;
    try {
      facebook?.XFBML?.parse(container.current);
    } catch {
      /* Direct post links remain usable if Facebook cannot render an embed. */
    }
  }, [ready, postKey]);

  if (posts.length === 0) return null;
  return (
    <section
      aria-labelledby="facebook-posts-heading"
      className="border-b border-cafe-border bg-cafe-paper"
    >
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cafe-accent">
              From our Facebook
            </p>
            <h2
              id="facebook-posts-heading"
              className="mt-3 font-display text-3xl tracking-[-0.04em] sm:text-4xl"
            >
              Latest from Caffeinawa
            </h2>
          </div>
          {settings.facebookUrl && (
            <a
              href={settings.facebookUrl}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-cafe-accent underline underline-offset-4"
            >
              Visit our Facebook page
            </a>
          )}
        </div>
        <p className="mb-6 text-sm text-cafe-muted">
          {failed
            ? "Facebook posts could not load here. Open a post below to view it on Facebook."
            : "If a post does not load, you can open it directly on Facebook."}
        </p>
        <div
          ref={container}
          className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3"
        >
          {posts.map((url, index) => {
            const video = /^(?:\/reel\/|\/[^/]+\/videos\/|\/video\.php$)/.test(
              new URL(url).pathname,
            );
            return (
              <article
                key={url}
                aria-label={`Facebook post ${index + 1}`}
                className="min-w-0 rounded-2xl border border-cafe-border bg-cafe-cream p-3"
              >
                <div
                  className={video ? "fb-video" : "fb-post"}
                  data-href={url}
                  data-lazy="true"
                  data-show-text="true"
                  data-allowfullscreen={video ? "true" : undefined}
                  data-autoplay={video ? "false" : undefined}
                />
                <a
                  href={url}
                  className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-cafe-accent underline underline-offset-4"
                >
                  {video ? "Watch video" : "View post"} {index + 1} on Facebook{" "}
                  <span aria-hidden="true">↗</span>
                </a>
              </article>
            );
          })}
        </div>
        <div id="fb-root" />
        <Script
          id="facebook-post-sdk"
          src="https://connect.facebook.net/en_US/sdk.js#xfbml=1&version=v27.0"
          strategy="lazyOnload"
          onReady={() => setReady(true)}
          onError={() => setFailed(true)}
        />
      </div>
    </section>
  );
}
