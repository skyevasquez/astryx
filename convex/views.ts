import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  requireMutationCaller,
  requireOwnedColumnMutation,
  requireOwnedDocumentMutation,
  requireOwnedDocumentQuery,
  requireOwnedGalleryItemMutation,
  requireQueryCaller,
  unauthorized,
} from "./authHelpers";

// ─── Kanban Columns ───

export const getKanbanColumns = query({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentQuery(ctx, args.sessionToken, args.documentId);
    return await ctx.db
      .query("kanbanColumns")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .order("asc")
      .collect();
  },
});

export const getKanbanCards = query({
  args: {
    sessionToken: v.string(),
    columnId: v.id("kanbanColumns"),
  },
  handler: async (ctx, args) => {
    const caller = await requireQueryCaller(ctx, args.sessionToken);
    const column = await ctx.db.get(args.columnId);
    if (!column) unauthorized(404);
    const doc = await ctx.db.get(column!.documentId);
    if (!doc) unauthorized(404);
    if (doc!.ownerId !== caller._id) unauthorized(403);
    return await ctx.db
      .query("kanbanCards")
      .withIndex("by_column", (q) => q.eq("columnId", args.columnId))
      .order("asc")
      .collect();
  },
});

export const createKanbanColumn = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
    name: v.string(),
    color: v.string(),
    order: v.number(),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(
      ctx,
      args.sessionToken,
      args.documentId
    );
    const now = Date.now();
    return await ctx.db.insert("kanbanColumns", {
      documentId: args.documentId,
      name: args.name,
      color: args.color,
      order: args.order,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateKanbanColumn = mutation({
  args: {
    sessionToken: v.string(),
    columnId: v.id("kanbanColumns"),
    name: v.optional(v.string()),
    color: v.optional(v.string()),
    order: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { sessionToken, columnId, ...fields } = args;
    await requireOwnedColumnMutation(ctx, sessionToken, columnId);
    await ctx.db.patch(columnId, { ...fields, updatedAt: Date.now() });
  },
});

export const deleteKanbanColumn = mutation({
  args: {
    sessionToken: v.string(),
    columnId: v.id("kanbanColumns"),
  },
  handler: async (ctx, args) => {
    await requireOwnedColumnMutation(ctx, args.sessionToken, args.columnId);
    const cards = await ctx.db
      .query("kanbanCards")
      .withIndex("by_column", (q) => q.eq("columnId", args.columnId))
      .collect();
    for (const card of cards) {
      await ctx.db.delete(card._id);
    }
    await ctx.db.delete(args.columnId);
  },
});

// ─── Kanban Cards ───

export const createKanbanCard = mutation({
  args: {
    sessionToken: v.string(),
    columnId: v.id("kanbanColumns"),
    title: v.string(),
    order: v.number(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Walk up: column → parent doc, verify ownership.
    await requireOwnedColumnMutation(ctx, args.sessionToken, args.columnId);
    const now = Date.now();
    return await ctx.db.insert("kanbanCards", {
      columnId: args.columnId,
      title: args.title,
      description: args.description,
      order: args.order,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateKanbanCard = mutation({
  args: {
    sessionToken: v.string(),
    cardId: v.id("kanbanCards"),
    title: v.optional(v.string()),
    columnId: v.optional(v.id("kanbanColumns")),
    order: v.optional(v.number()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { sessionToken, cardId, columnId, ...fields } = args;
    const caller = await requireMutationCaller(ctx, sessionToken);

    const card = await ctx.db.get(cardId);
    if (!card) unauthorized(404);
    const currentColumn = await ctx.db.get(card!.columnId);
    if (!currentColumn) unauthorized(404);
    const currentDoc = await ctx.db.get(currentColumn!.documentId);
    if (!currentDoc) unauthorized(404);
    if (currentDoc!.ownerId !== caller._id) unauthorized(403);

    // H6: if columnId is being changed, the target column must belong to the
    // SAME document as the card's current column. Cross-document moves are
    // rejected (400) since a card should never leave its owning document.
    if (columnId !== undefined && columnId !== card!.columnId) {
      const targetColumn = await ctx.db.get(columnId);
      if (!targetColumn) unauthorized(404);
      const targetDoc = await ctx.db.get(targetColumn!.documentId);
      if (!targetDoc) unauthorized(404);
      if (targetDoc!.ownerId !== caller._id) unauthorized(403);
      if (targetDoc!._id !== currentDoc!._id) {
        throw new ConvexError({
          message: "Cannot move a card across documents",
          code: 400,
        });
      }
    }

    const patch: Record<string, unknown> = { ...fields, updatedAt: Date.now() };
    if (columnId !== undefined) patch.columnId = columnId;
    await ctx.db.patch(cardId, patch);
  },
});

export const deleteKanbanCard = mutation({
  args: {
    sessionToken: v.string(),
    cardId: v.id("kanbanCards"),
  },
  handler: async (ctx, args) => {
    const caller = await requireMutationCaller(ctx, args.sessionToken);
    const card = await ctx.db.get(args.cardId);
    if (!card) unauthorized(404);
    const column = await ctx.db.get(card!.columnId);
    if (!column) unauthorized(404);
    const doc = await ctx.db.get(column!.documentId);
    if (!doc) unauthorized(404);
    if (doc!.ownerId !== caller._id) unauthorized(403);
    await ctx.db.delete(args.cardId);
  },
});

// ─── Gallery Items ───

export const getGalleryItems = query({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentQuery(ctx, args.sessionToken, args.documentId);
    return await ctx.db
      .query("galleryItems")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .order("asc")
      .collect();
  },
});

export const createGalleryItem = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
    title: v.string(),
    type: v.union(v.literal("document"), v.literal("image"), v.literal("link")),
    preview: v.optional(v.string()),
    url: v.optional(v.string()),
    order: v.number(),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(
      ctx,
      args.sessionToken,
      args.documentId
    );
    const now = Date.now();
    return await ctx.db.insert("galleryItems", {
      documentId: args.documentId,
      title: args.title,
      type: args.type,
      preview: args.preview,
      url: args.url,
      order: args.order,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const deleteGalleryItem = mutation({
  args: {
    sessionToken: v.string(),
    itemId: v.id("galleryItems"),
  },
  handler: async (ctx, args) => {
    await requireOwnedGalleryItemMutation(
      ctx,
      args.sessionToken,
      args.itemId
    );
    await ctx.db.delete(args.itemId);
  },
});
