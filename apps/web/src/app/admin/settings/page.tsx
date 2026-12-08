"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SiteSettingsInput } from "@caffeinawa/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSiteSettings } from "@/features/site/SiteSettingsProvider";
import {
  getAdminSiteSettings,
  updateSiteSettings,
} from "@/features/site/site.api";
const postFields: readonly string[] = [
  "facebookPostUrl1",
  "facebookPostUrl2",
  "facebookPostUrl3",
];
const socialFields: readonly string[] = [
  "facebookUrl",
  "instagramUrl",
  "tiktokUrl",
  "xUrl",
];
const fields = [
  ["homeTitle", "Homepage heading", 120],
  ["homeDescription", "Homepage introduction", 600],
  ["heroImageUrl", "Hero image URL", 1000],
  ["footerTagline", "Footer description", 250],
  ["location", "Location", 200],
  ["contactEmail", "Email address", 254],
  ["contactPhone", "Phone number", 16],
  ["openingHours", "Opening hours", 300],
  ["facebookUrl", "Facebook page URL", 500],
  ["facebookPostUrl1", "Facebook post 1 (newest)", 1000],
  ["facebookPostUrl2", "Facebook post 2", 1000],
  ["facebookPostUrl3", "Facebook post 3", 1000],
  ["instagramUrl", "Instagram profile URL", 500],
  ["tiktokUrl", "TikTok profile URL", 500],
  ["xUrl", "X (Twitter) profile URL", 500],
] as const;
const groups: {
  title: string;
  description: string;
  names: (typeof fields)[number][0][];
}[] = [
  {
    title: "Homepage",
    description: "The introduction and imagery customers see first.",
    names: ["homeTitle", "homeDescription", "heroImageUrl", "footerTagline"],
  },
  {
    title: "Contact & hours",
    description: "Help customers find and contact your café.",
    names: ["location", "contactEmail", "contactPhone", "openingHours"],
  },
  {
    title: "Social profiles",
    description: "Show only the social accounts you use.",
    names: ["facebookUrl", "instagramUrl", "tiktokUrl", "xUrl"],
  },
  {
    title: "Facebook posts",
    description: "Choose up to three public posts for the homepage.",
    names: ["facebookPostUrl1", "facebookPostUrl2", "facebookPostUrl3"],
  },
];
export default function SiteSettingsPage() {
  const { accessToken } = useAuth();
  const { publish } = useSiteSettings();
  const client = useQueryClient();
  const [draft, setDraft] = useState<SiteSettingsInput | null>(null),
    [error, setError] = useState<string | null>(null),
    [success, setSuccess] = useState(false);
  const saving = useRef(false);
  const key = ["admin", "site-settings"] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getAdminSiteSettings(accessToken!, signal),
    enabled: !!accessToken,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (values: SiteSettingsInput) =>
      updateSiteSettings(accessToken!, values),
    retry: false,
  });
  const current = draft ?? query.data;
  const busy = mutation.isPending || query.isFetching;
  function input(value: SiteSettingsInput): SiteSettingsInput {
    return Object.fromEntries([
      ...fields.map(([name]) => [name, value[name]]),
      ["revision", value.revision],
    ]) as unknown as SiteSettingsInput;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!accessToken || !draft || saving.current) return;
    saving.current = true;
    setError(null);
    setSuccess(false);
    try {
      await client.cancelQueries({ queryKey: key });
      const value = await mutation.mutateAsync(draft);
      client.setQueryData(key, value);
      setDraft(null);
      publish(value);
      setSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save site details.");
    } finally {
      saving.current = false;
    }
  }
  async function reload() {
    if (busy) return;
    setError(null);
    setSuccess(false);
    const result = await query.refetch();
    if (result.isSuccess) setDraft(null);
  }
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <h1 className="text-3xl font-semibold text-cafe-espresso">
        Site details
      </h1>
      <p className="mt-3 text-cafe-muted">
        Update the details shown on your website.
      </p>
      {(error || query.isError) && (
        <div role="alert" className="mt-5 text-status-error">
          {error ?? "Unable to load site details. Please try again."}{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => void reload()}
            className="underline"
          >
            Reload details
          </button>
        </div>
      )}
      {success && (
        <p role="status" className="mt-5 text-status-success">
          Site details saved.
        </p>
      )}
      {!current && query.isPending && (
        <p role="status">Loading site details…</p>
      )}
      {current && (
        <form onSubmit={submit} className="mt-8 space-y-5">
          <fieldset disabled={busy} className="space-y-5">
            {groups.map((group) => (
              <section
                key={group.title}
                aria-label={group.title}
                className="rounded-xl border border-cafe-border bg-cafe-paper p-5 sm:p-6"
              >
                <h2 className="text-lg font-semibold text-cafe-espresso">
                  {group.title}
                </h2>
                <p className="mt-1 text-sm text-cafe-muted">
                  {group.description}
                </p>
                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  {fields
                    .filter(([name]) => group.names.includes(name))
                    .map(([name, label, max]) => {
                      return (
                        <div key={name}>
                          <label
                            htmlFor={name}
                            className="block text-sm font-medium text-cafe-espresso"
                          >
                            {label}
                          </label>
                          {[
                            "homeTitle",
                            "homeDescription",
                            "openingHours",
                          ].includes(name) ? (
                            <textarea
                              id={name}
                              maxLength={max}
                              required={name !== "openingHours"}
                              value={current[name]}
                              onChange={(e) => {
                                setDraft({
                                  ...input(current),
                                  [name]: e.target.value,
                                });
                                setSuccess(false);
                              }}
                              rows={3}
                              className="mt-2 w-full rounded-lg border border-cafe-input-border bg-cafe-paper p-3 text-cafe-espresso"
                            />
                          ) : (
                            <input
                              id={name}
                              maxLength={max}
                              required={
                                !socialFields.includes(name) &&
                                !postFields.includes(name)
                              }
                              type={
                                name === "contactEmail"
                                  ? "email"
                                  : name === "contactPhone"
                                    ? "tel"
                                    : socialFields.includes(name) ||
                                        postFields.includes(name)
                                      ? "url"
                                      : "text"
                              }
                              value={current[name]}
                              onChange={(e) => {
                                setDraft({
                                  ...input(current),
                                  [name]: e.target.value,
                                });
                                setSuccess(false);
                              }}
                              className="mt-2 w-full rounded-lg border border-cafe-input-border bg-cafe-paper p-3 text-cafe-espresso"
                            />
                          )}
                          {postFields.includes(name) && (
                            <p className="mt-1 text-sm text-cafe-muted">
                              Optional. Copy a public post or reel link from its
                              publishing time on Facebook, not a shortened share
                              link. Keep the newest first; leave blank to hide a
                              post.
                            </p>
                          )}
                          {socialFields.includes(name) && (
                            <p className="mt-1 text-sm text-cafe-muted">
                              Optional. Leave blank to hide the icon. Use the
                              full HTTPS profile URL.
                            </p>
                          )}
                          {name === "heroImageUrl" && (
                            <p className="mt-1 text-sm text-cafe-muted">
                              Use an HTTPS image URL, or /images/menu-hero.png
                              for the default image.
                            </p>
                          )}
                          {name === "contactPhone" && (
                            <p className="mt-1 text-sm text-cafe-muted">
                              Include the country code, for example
                              +639175478881.
                            </p>
                          )}
                          {name === "openingHours" && (
                            <p className="mt-1 text-sm text-cafe-muted">
                              Hours are displayed to customers. Ordering is
                              opened and closed separately.
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              </section>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-cafe-border bg-cafe-paper p-4">
            <button
              type="submit"
              disabled={busy || !draft}
              className="rounded-full bg-cafe-primary px-5 py-3 font-medium text-cafe-on-primary disabled:opacity-50"
            >
              {mutation.isPending ? "Saving…" : "Save details"}
            </button>
            <button
              type="button"
              disabled={busy || !draft}
              onClick={() => {
                setDraft(null);
                setSuccess(false);
              }}
              className="rounded-full border border-cafe-border px-5 py-3 text-cafe-espresso disabled:opacity-50"
            >
              Cancel changes
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
