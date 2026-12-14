const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseInitialAdminEmail(raw: string | undefined): string | null {
  const email = raw?.trim().toLowerCase() ?? "";
  if (!email) return null;
  if (email.length > 320 || !EMAIL.test(email)) {
    throw new Error("INITIAL_ADMIN_EMAIL 不是有效邮箱");
  }
  return email;
}
