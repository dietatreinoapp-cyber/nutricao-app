/** E-mails dos Super Admins (donos da plataforma). Sempre comparar normalizado. */
export const PLATFORM_OWNER_EMAILS = [
  "caio.correa.goulart@gmail.com",
  "jlgoulart@gmail.com",
] as const;

export type PlatformOwnerEmail = (typeof PLATFORM_OWNER_EMAILS)[number];

export function normalizePlatformEmail(email: string | null | undefined): string {
  return String(email ?? "").trim().toLowerCase();
}

export function isPlatformOwnerEmail(email: string | null | undefined): boolean {
  const norm = normalizePlatformEmail(email);
  return (PLATFORM_OWNER_EMAILS as readonly string[]).includes(norm);
}

export function isProtectedPlatformOwnerEmail(email: string | null | undefined): boolean {
  return isPlatformOwnerEmail(email);
}