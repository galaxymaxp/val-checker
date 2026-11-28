const HOST_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

/**
 * Builds an absolute URL on the origin the browser actually used.
 *
 * Under the standalone Next.js server (Cloud Run), a route handler's
 * `request.url` carries the bind address, `http://0.0.0.0:8080`, so a redirect
 * built from it sends the browser to an address it cannot reach. Cloud Run's
 * front end passes the public hostname in `Host` and the scheme in
 * `X-Forwarded-Proto`. `X-Forwarded-Host` is ignored because any client can set
 * it. Without a usable `Host` header the request URL is used as before.
 */
export function publicUrl(path: string, request: Request): URL {
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host")?.trim();
  if (!host || !HOST_PATTERN.test(host)) {
    return new URL(path, requestUrl);
  }

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const protocol =
    forwardedProto === "https" || forwardedProto === "http"
      ? `${forwardedProto}:`
      : requestUrl.protocol;

  return new URL(path, `${protocol}//${host}`);
}
