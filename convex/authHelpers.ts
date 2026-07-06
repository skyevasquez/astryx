import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { ConvexError } from "convex/values";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Hash a session token with SHA-256. Only the hash is stored in the DB so a
 * leaked `sessions` row cannot be replayed.
 */
export async function hashToken(token: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Resolve the authenticated user for a session token, or null if invalid /
 * expired. Read-only: suitable for use from queries.
 *
 * NOTE on the QueryCtx/mutation-patch issue: `getSessionUser` is called from
 * both queries and mutations. Sliding-expiry (patching `lastUsedAt`) and
 * deleting expired rows are writes, which `QueryCtx` cannot perform. To keep
 * the API simple, this helper only READS here:
 *   - Hard `expiresAt` is still enforced (expired => null).
 *   - `lastUsedAt` patch + expired-row cleanup happen in mutations via
 *     `refreshSession` / `reapExpiredSession`.
 * Skipping the sliding patch on reads is safe: `expiresAt` still enforces the
 * 30-day cap; `lastUsedAt` is updated opportunistically on writes.
 */
export async function getSessionUser(
  ctx: QueryCtx,
  sessionToken: string
): Promise<Doc<"users"> | null> {
  if (!sessionToken) return null;
  const tokenHash = await hashToken(sessionToken);
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .first();
  // .first() (not .unique()) so a duplicate tokenHash row (bug/race/manual
  // edit) doesn't hard-fail every authenticated call — we just use the first.
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt < now) {
    return null;
  }
  const user = await ctx.db.get(session.userId);
  return user ?? null;
}

/**
 * Mutation-side companion to `getSessionUser`: resolves the user AND updates
 * `lastUsedAt` (sliding expiry) and reaps expired rows. Mutation helpers
 * should prefer this.
 */
export async function refreshSessionUser(
  ctx: MutationCtx,
  sessionToken: string
): Promise<Doc<"users"> | null> {
  if (!sessionToken) return null;
  const tokenHash = await hashToken(sessionToken);
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .first();
  // .first() (not .unique()): see getSessionUser — avoids hard-failing on a
  // duplicate tokenHash row.
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt < now) {
    await ctx.db.delete(session._id);
    return null;
  }
  await ctx.db.patch(session._id, { lastUsedAt: now });
  const user = await ctx.db.get(session.userId);
  return user ?? null;
}

// ─── Authorization helpers ───
//
// These helpers resolve the caller via the session token and verify ownership
// of documents / columns / cards / gallery items. They throw `ConvexError`
// with a structured `{ message, code }` payload so the frontend can detect
// 401 (unauthenticated) vs 403 (forbidden) and react accordingly.

export function unauthorized(code = 401): never {
  throw new ConvexError({ message: "Unauthorized", code });
}

/**
 * Resolve the caller for a mutation, throwing 401 if invalid. Sliding-expiry
 * safe (uses `refreshSessionUser`).
 */
export async function requireMutationCaller(
  ctx: MutationCtx,
  sessionToken: string
): Promise<Doc<"users">> {
  const caller = await refreshSessionUser(ctx, sessionToken);
  if (!caller) unauthorized(401);
  return caller;
}

/**
 * Resolve the caller for a query, throwing 401 if invalid. Read-only.
 */
export async function requireQueryCaller(
  ctx: QueryCtx,
  sessionToken: string
): Promise<Doc<"users">> {
  const caller = await getSessionUser(ctx, sessionToken);
  if (!caller) unauthorized(401);
  return caller;
}

/**
 * Resolve caller + fetch a document, throwing 401/403 if the caller does not
 * own it. Mutation-path (uses `refreshSessionUser`).
 */
export async function requireOwnedDocumentMutation(
  ctx: MutationCtx,
  sessionToken: string,
  documentId: Id<"documents">
): Promise<Doc<"documents">> {
  const caller = await requireMutationCaller(ctx, sessionToken);
  const doc = await ctx.db.get(documentId);
  if (!doc) unauthorized(404);
  if (doc.ownerId !== caller._id) unauthorized(403);
  return doc;
}

/**
 * Resolve caller + fetch a document, throwing 401/403 if the caller does not
 * own it. Query-path (uses `getSessionUser`).
 */
export async function requireOwnedDocumentQuery(
  ctx: QueryCtx,
  sessionToken: string,
  documentId: Id<"documents">
): Promise<Doc<"documents">> {
  const caller = await requireQueryCaller(ctx, sessionToken);
  const doc = await ctx.db.get(documentId);
  if (!doc) unauthorized(404);
  if (doc.ownerId !== caller._id) unauthorized(403);
  return doc;
}

/**
 * Resolve caller + fetch a kanban column and its parent document, verifying
 * the caller owns the document. Mutation-path. Returns the column + parent
 * doc so callers don't need a second fetch.
 */
export async function requireOwnedColumnMutation(
  ctx: MutationCtx,
  sessionToken: string,
  columnId: Id<"kanbanColumns">
): Promise<{ column: Doc<"kanbanColumns">; doc: Doc<"documents"> }> {
  const caller = await requireMutationCaller(ctx, sessionToken);
  const column = await ctx.db.get(columnId);
  if (!column) unauthorized(404);
  const doc = await ctx.db.get(column.documentId);
  if (!doc) unauthorized(404);
  if (doc.ownerId !== caller._id) unauthorized(403);
  return { column, doc };
}

/**
 * Resolve caller + fetch a gallery item and its parent document, verifying
 * ownership. Mutation-path.
 */
export async function requireOwnedGalleryItemMutation(
  ctx: MutationCtx,
  sessionToken: string,
  itemId: Id<"galleryItems">
): Promise<{ item: Doc<"galleryItems">; doc: Doc<"documents"> }> {
  const caller = await requireMutationCaller(ctx, sessionToken);
  const item = await ctx.db.get(itemId);
  if (!item) unauthorized(404);
  const doc = await ctx.db.get(item.documentId);
  if (!doc) unauthorized(404);
  if (doc.ownerId !== caller._id) unauthorized(403);
  return { item, doc };
}