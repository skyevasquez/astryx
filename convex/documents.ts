import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  requireMutationCaller,
  requireOwnedDocumentMutation,
  requireOwnedDocumentQuery,
  requireQueryCaller,
  unauthorized,
} from "./authHelpers";

const VALID_CONTENT_TYPES = ["editor", "table", "kanban", "gallery"] as const;
type ContentType = (typeof VALID_CONTENT_TYPES)[number];

const contentTypeValidator = v.union(
  v.literal("editor"),
  v.literal("table"),
  v.literal("kanban"),
  v.literal("gallery"),
);

function normalizeContentType(type?: string): ContentType {
  return type && (VALID_CONTENT_TYPES as readonly string[]).includes(type)
    ? (type as ContentType)
    : "editor";
}

/**
 * Cycle check (H12): before reparenting `documentId` under `newParentId`,
 * walk up the parent chain from `newParentId`. If we hit `documentId`, the
 * move would create a cycle. Also rejects self-parenting.
 */
async function assertNoCycle(
  ctx: any,
  documentId: Id<"documents">,
  newParentId: Id<"documents">
): Promise<void> {
  if (newParentId === documentId) {
    throw new ConvexError({ message: "A document cannot be its own parent", code: 400 });
  }
  let cursor: Id<"documents"> | undefined = newParentId;
  // Cap iterations to avoid an infinite loop if the data is ever corrupt;
  // the documents table will never be deeper than this in practice.
  for (let i = 0; i < 1024 && cursor; i++) {
    const node = await ctx.db.get(cursor);
    if (!node) break;
    if (node._id === documentId) {
      throw new ConvexError({
        message: "Cannot move a document inside its own descendant",
        code: 400,
      });
    }
    cursor = node.parentId;
  }
}

// ─── Documents CRUD ───

export const createDocument = mutation({
  args: {
    title: v.string(),
    sessionToken: v.string(),
    parentId: v.optional(v.id("documents")),
    contentType: v.optional(contentTypeValidator),
  },
  handler: async (ctx, args) => {
    const caller = await requireMutationCaller(ctx, args.sessionToken);
    // If a parent is supplied, the caller must own it (otherwise a user could
    // nest under another user's document and later read it via parent walks).
    if (args.parentId) {
      const parent = await ctx.db.get(args.parentId);
      if (!parent) unauthorized(404);
      if (parent.ownerId !== caller._id) unauthorized(403);
    }
    const now = Date.now();
    const contentType = normalizeContentType(args.contentType);
    const docId = await ctx.db.insert("documents", {
      title: args.title,
      ownerId: caller._id,
      parentId: args.parentId,
      contentType,
      content: "",
      icon: undefined,
      coverUrl: undefined,
      order: 0,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    // If it's an editor doc, add an initial block
    if (!args.contentType || args.contentType === "editor") {
      await ctx.db.insert("documentBlocks", {
        documentId: docId,
        type: "text",
        content: "",
        order: 0,
        createdAt: now,
        updatedAt: now,
      });
    }

    // If it's a table doc, create empty table data
    if (args.contentType === "table") {
      await ctx.db.insert("tableData", {
        documentId: docId,
        columns: [
          { id: "col_1", name: "Name", type: "text" },
          { id: "col_2", name: "Status", type: "select", options: ["Todo", "In Progress", "Done"] },
        ],
        rows: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    return docId;
  },
});

export const getDocument = query({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentQuery(ctx, args.sessionToken, args.documentId);
    return await ctx.db.get(args.documentId);
  },
});

export const getDocumentsByParent = query({
  args: {
    sessionToken: v.string(),
    parentId: v.optional(v.id("documents")),
  },
  handler: async (ctx, args) => {
    const caller = await requireQueryCaller(ctx, args.sessionToken);
    return await ctx.db
      .query("documents")
      .withIndex("by_owner", (q) => q.eq("ownerId", caller._id))
      .filter((q) =>
        q.and(
          args.parentId
            ? q.eq(q.field("parentId"), args.parentId)
            : q.eq(q.field("parentId"), undefined),
          q.eq(q.field("isArchived"), false)
        )
      )
      .order("asc")
      .collect();
  },
});

export const getAllDocuments = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireQueryCaller(ctx, args.sessionToken);
    return await ctx.db
      .query("documents")
      .withIndex("by_owner_archived", (q) =>
        q.eq("ownerId", caller._id).eq("isArchived", false)
      )
      .order("asc")
      .collect();
  },
});

export const getArchivedDocuments = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireQueryCaller(ctx, args.sessionToken);
    return await ctx.db
      .query("documents")
      .withIndex("by_owner_archived", (q) =>
        q.eq("ownerId", caller._id).eq("isArchived", true)
      )
      .order("desc")
      .collect();
  },
});

export const updateDocument = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
    title: v.optional(v.string()),
    content: v.optional(v.string()),
    icon: v.optional(v.string()),
    coverUrl: v.optional(v.string()),
    parentId: v.optional(v.union(v.id("documents"), v.null())),
    order: v.optional(v.number()),
    contentType: v.optional(contentTypeValidator),
    lastEditedBy: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const { sessionToken, documentId, parentId, contentType, ...fields } = args;
    await requireOwnedDocumentMutation(ctx, sessionToken, documentId);

    // H12: cycle + ownership check when reparenting.
    if (parentId !== undefined && parentId !== null) {
      const caller = await requireMutationCaller(ctx, sessionToken);
      const parent = await ctx.db.get(parentId);
      if (!parent) unauthorized(404);
      // Defense in depth: don't let a doc be nested under another user's doc.
      if (parent.ownerId !== caller._id) unauthorized(403);
      await assertNoCycle(ctx, documentId, parentId);
    }

    const patch: Record<string, unknown> = { ...fields, updatedAt: Date.now() };
    if (parentId !== undefined) {
      // `parentId` is `Id<"documents"> | null` here. Schema is
      // `v.optional(v.id("documents"))` which rejects `null`, so map null
      // (the "clear parent" signal) to `undefined` (Convex removes the field).
      patch.parentId = parentId ?? undefined;
    }
    if (contentType !== undefined) {
      patch.contentType = contentType;
    }
    await ctx.db.patch(documentId, patch);
  },
});

export const archiveDocument = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(ctx, args.sessionToken, args.documentId);
    await ctx.db.patch(args.documentId, {
      isArchived: true,
      updatedAt: Date.now(),
    });
  },
});

export const restoreDocument = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(ctx, args.sessionToken, args.documentId);
    await ctx.db.patch(args.documentId, {
      isArchived: false,
      updatedAt: Date.now(),
    });
  },
});

export const deleteDocument = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(
      ctx,
      args.sessionToken,
      args.documentId
    );

    // Cascading delete — Convex serializes within a single mutation so this
    // is atomic.
    // 1. All documentBlocks for the doc.
    const blocks = await ctx.db
      .query("documentBlocks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const b of blocks) await ctx.db.delete(b._id);

    // 2. The tableData row (if any).
    const tableRow = await ctx.db
      .query("tableData")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .first();
    if (tableRow) await ctx.db.delete(tableRow._id);

    // 3. All collaboratorSessions for the doc.
    const collabs = await ctx.db
      .query("collaboratorSessions")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const c of collabs) await ctx.db.delete(c._id);

    // 4. All kanbanColumns for the doc AND their kanbanCards.
    const columns = await ctx.db
      .query("kanbanColumns")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const col of columns) {
      const cards = await ctx.db
        .query("kanbanCards")
        .withIndex("by_column", (q) => q.eq("columnId", col._id))
        .collect();
      for (const card of cards) await ctx.db.delete(card._id);
      await ctx.db.delete(col._id);
    }

    // 5. All galleryItems for the doc.
    const items = await ctx.db
      .query("galleryItems")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const it of items) await ctx.db.delete(it._id);

    // 6. Reassign children: orphan them to root rather than cascade-deleting.
    //    ( parentId === documentId  =>  parentId = undefined )
    const children = await ctx.db
      .query("documents")
      .withIndex("by_parent", (q) => q.eq("parentId", args.documentId))
      .collect();
    for (const child of children) {
      await ctx.db.patch(child._id, { parentId: undefined });
    }

    // 7. Finally the document itself.
    await ctx.db.delete(args.documentId);
  },
});

// ─── Blocks ───

export const saveBlocks = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
    blocks: v.array(
      v.object({
        _id: v.optional(v.id("documentBlocks")),
        type: v.string(),
        content: v.string(),
        order: v.number(),
        meta: v.optional(v.any()),
      })
    ),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(
      ctx,
      args.sessionToken,
      args.documentId
    );
    const now = Date.now();
    const existingBlocks = await ctx.db
      .query("documentBlocks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();

    const existingMap = new Map(existingBlocks.map((b) => [b._id.toString(), b]));
    const incomingIds = new Set(
      args.blocks.filter((b) => b._id).map((b) => b._id!.toString())
    );

    // Delete removed blocks
    for (const existing of existingBlocks) {
      if (!incomingIds.has(existing._id.toString())) {
        await ctx.db.delete(existing._id);
      }
    }

    // Upsert blocks
    for (const block of args.blocks) {
      if (block._id && existingMap.has(block._id.toString())) {
        await ctx.db.patch(block._id, {
          type: block.type,
          content: block.content,
          order: block.order,
          meta: block.meta,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("documentBlocks", {
          documentId: args.documentId,
          type: block.type,
          content: block.content,
          order: block.order,
          meta: block.meta,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await ctx.db.patch(args.documentId, { updatedAt: now });
  },
});

export const getBlocks = query({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentQuery(ctx, args.sessionToken, args.documentId);
    return await ctx.db
      .query("documentBlocks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .order("asc")
      .collect();
  },
});

// ─── Table Data ───

export const getTableData = query({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentQuery(ctx, args.sessionToken, args.documentId);
    return await ctx.db
      .query("tableData")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .first();
  },
});

export const saveTableData = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
    columns: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        type: v.string(),
        options: v.optional(v.array(v.string())),
      })
    ),
    rows: v.array(
      v.object({
        id: v.string(),
        cells: v.record(v.string(), v.any()),
        order: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentMutation(
      ctx,
      args.sessionToken,
      args.documentId
    );
    const existing = await ctx.db
      .query("tableData")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .first();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        columns: args.columns,
        rows: args.rows,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("tableData", {
        documentId: args.documentId,
        columns: args.columns,
        rows: args.rows,
        createdAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.patch(args.documentId, { updatedAt: now });
  },
});

// ─── Collaborator Sessions ───

export const trackPresence = mutation({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    const caller = await requireMutationCaller(ctx, args.sessionToken);
    // Presence follows read access: the caller must own the document.
    const doc = await ctx.db.get(args.documentId);
    if (!doc) unauthorized(404);
    if (doc.ownerId !== caller._id) unauthorized(403);

    const existing = await ctx.db
      .query("collaboratorSessions")
      .withIndex("by_document_user", (q) =>
        q.eq("documentId", args.documentId).eq("userId", caller._id)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        isActive: true,
        lastActiveAt: Date.now(),
      });
    } else {
      await ctx.db.insert("collaboratorSessions", {
        documentId: args.documentId,
        userId: caller._id,
        userName: caller.name,
        isActive: true,
        lastActiveAt: Date.now(),
      });
    }
  },
});

export const getActiveCollaborators = query({
  args: {
    sessionToken: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireOwnedDocumentQuery(ctx, args.sessionToken, args.documentId);
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    const sessions = await ctx.db
      .query("collaboratorSessions")
      .withIndex("by_document_active", (q) =>
        q
          .eq("documentId", args.documentId)
          .eq("isActive", true)
          .gte("lastActiveAt", fiveMinutesAgo)
      )
      .collect();

    // C2: sanitize — drop raw userId, only expose a display name + lastActive.
    return sessions.map((s) => ({
      userName: s.userName,
      lastActiveAt: s.lastActiveAt,
    }));
  },
});
