export function getNameInitials(fname: string, lname: string) {
  return `${fname.charAt(0)}${lname.charAt(0)}`;
}

export { resolveImageUrl } from "./urlConfig";

const normalizeBaseUrl = (url: string | undefined) => {
  const baseUrl = url?.trim() || "/";

  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
};

export function getPublicAssetUrl(assetPath: string) {
  const baseUrl = normalizeBaseUrl(import.meta.env.BASE_URL);
  const cleanedPath = assetPath.replace(/^\/+/, "");

  return `${baseUrl}${cleanedPath}`;
}
