export function isPublicMaintenancePath(path: string): boolean {
  if (!path) return false;
  if (path === "/admin" || path.startsWith("/admin/")) return false;
  if (path.startsWith("/api/admin") || path.startsWith("/api/auth") || path.startsWith("/api/site")) return false;
  return true;
}
