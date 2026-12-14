export function siteUrl() {
  const preview =
    process.env.VERCEL_ENV === "preview"
      ? process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL
      : null;
  const url = URL.parse(
    process.env.SITE_URL || (preview ? `https://${preview}` : "")
  );
  if (url?.protocol === "https:" || url?.protocol === "http:") {
    return url;
  }
  return null;
}
