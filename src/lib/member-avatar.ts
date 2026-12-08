/**
 * DiceBear initials avatar URL (no API key required). DiceBear draws the initials from the seed,
 * so the seed must be the member's name. Seeding with the member id drew "ME" for every member.
 * The second argument is kept for callers but no longer changes the picture.
 */
export function buildMemberAvatarUrl(name: string, _seed?: string): string {
  const value = encodeURIComponent(name.trim() || "Member");
  return `https://api.dicebear.com/9.x/initials/svg?seed=${value}&backgroundColor=f97316,fb923c,fdba74`;
}

export const MAX_MEMBER_PHOTO_BYTES = 512_000;

export const ALLOWED_MEMBER_PHOTO_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
