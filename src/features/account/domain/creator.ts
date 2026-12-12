export const signInProvider = "google";

export function creatorFromIdentity(
  identity?: { id: string; email?: string; provider?: string } | null
) {
  if (identity?.provider !== signInProvider || !identity.email) {
    return null;
  }
  return { id: identity.id, email: identity.email };
}
