export type SecurityHeader = { name: string; value: string };

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[(.*)]$/, '$1');
}

function isLoopbackHost(hostname: string): boolean {
  const host = normalizeHost(hostname);
  return host === 'localhost' || host === '::1' || host.startsWith('127.');
}

function effectivePort(url: URL): string {
  if (url.port) {
    return url.port;
  }
  return url.protocol === 'https:' ? '443' : '80';
}

export function isAllowedBrowserOrigin(
  origin: string | string[] | undefined,
  appUrl: string,
): boolean {
  const rawOrigin = Array.isArray(origin) ? origin[0] : origin;
  if (!rawOrigin) {
    return true;
  }

  try {
    const originUrl = new URL(rawOrigin);
    const configuredUrl = new URL(appUrl);

    if (originUrl.origin === configuredUrl.origin) {
      return true;
    }

    return (
      originUrl.protocol === configuredUrl.protocol &&
      effectivePort(originUrl) === effectivePort(configuredUrl) &&
      isLoopbackHost(originUrl.hostname) &&
      isLoopbackHost(configuredUrl.hostname)
    );
  } catch {
    return false;
  }
}

export function resolveFrameHeader(
  iframeEmbedAllowed: boolean,
  allowedOrigins: string[],
): SecurityHeader | null {
  if (!iframeEmbedAllowed) {
    return { name: 'X-Frame-Options', value: 'SAMEORIGIN' };
  }

  if (allowedOrigins.length === 0) {
    return null;
  }

  return {
    name: 'Content-Security-Policy',
    value: `frame-ancestors 'self' ${allowedOrigins.join(' ')}`,
  };
}
