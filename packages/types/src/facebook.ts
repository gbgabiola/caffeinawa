/** Public post and video permalinks only; page links and shortened share links are not posts. */
export function isFacebookPostUrl(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 1000 ||
    /\s/.test(value)
  )
    return false;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !["facebook.com", "www.facebook.com", "m.facebook.com"].includes(
        url.hostname,
      ) ||
      url.username ||
      url.password ||
      url.port ||
      url.hash
    )
      return false;
    if (/^\/[^/]+\/posts\/(?:[^/]+\/)?[a-zA-Z0-9._-]+\/?$/.test(url.pathname))
      return true;
    if (
      /^\/reel\/\d+\/?$/.test(url.pathname) ||
      /^\/[^/]+\/videos\/(?:[^/]+\/)?\d+\/?$/.test(url.pathname)
    )
      return true;
    if (url.pathname === "/video.php")
      return /^\d+$/.test(url.searchParams.get("v") ?? "");
    if (["/photo.php", "/photo", "/photo/"].includes(url.pathname))
      return /^\d+$/.test(url.searchParams.get("fbid") ?? "");
    return (
      url.pathname === "/permalink.php" &&
      /^[a-zA-Z0-9._-]+$/.test(url.searchParams.get("story_fbid") ?? "") &&
      /^\d+$/.test(url.searchParams.get("id") ?? "")
    );
  } catch {
    return false;
  }
}
