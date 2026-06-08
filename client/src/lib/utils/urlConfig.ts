/**
 * Centralized URL configuration
 * Derives all service URLs from a single VITE_API_BASE_URL
 *
 * Local dev:  VITE_API_BASE_URL=http://localhost:5000
 * Production: VITE_API_BASE_URL=/ (uses window.location.origin)
 */

export const getBaseUrl = (): string => {
  const env = import.meta.env.VITE_API_BASE_URL?.trim();

  if (env && /^https?:\/\//i.test(env)) {
    // Full URL provided (local dev)
    return env.replace(/\/+$/, "");
  }

  if (env === "/" || !env) {
    // Relative path or empty (production)
    return window.location.origin;
  }

  // Relative path like /subfolder
  return `${window.location.origin}${env}`.replace(/\/+$/, "");
};

/**
 * Get API base URL (with /api/v1)
 * Local: http://localhost:5000/api/v1
 * Prod:  https://example.com/api/v1
 */
export const getApiUrl = (): string => {
  const base = getBaseUrl();
  return `${base}`;
};

/**
 * Get Socket.IO URL (without /api/v1)
 * Local: http://localhost:5000
 * Prod:  https://example.com
 */
export const getSocketUrl = (): string => {
  return getBaseUrl();
};

/**
 * Get Storage/uploads URL
 * Local: http://localhost:5000/uploads
 * Prod:  https://example.com/uploads
 */
export const getStorageUrl = (): string => {
  const base = getBaseUrl();
  return `${base}`;
};

/**
 * Normalize a URL path (trim slashes, ensure leading slash)
 */
export const normalizePath = (path: string): string => {
  return `/${path.replace(/^\/+|\/+$/g, "")}`;
};

/**
 * Resolve image URL with storage base
 * Handles data: URLs, blob: URLs, absolute URLs, and relative /uploads paths
 */
export const resolveImageUrl = (url: string | null | undefined): string => {
  if (!url) return "";

  const trimmed = url.trim();

  // Pass through data URLs, blob URLs, and absolute URLs
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }

  // Resolve relative /uploads paths
  if (/^\/?uploads\//i.test(trimmed)) {
    const storageBase = getStorageUrl();
    const cleanPath = trimmed.replace(/^\/+/, "");
    return `${storageBase}/${cleanPath}`;
  }

  // Resolve public assets
  const baseUrl = normalizePath(import.meta.env.BASE_URL || "/");
  const cleanedPath = trimmed.replace(/^\/+/, "");
  return `${baseUrl}${cleanedPath}`;
};
