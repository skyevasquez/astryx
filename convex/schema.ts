import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    name: v.string(),
    passwordHash: v.string(),
    avatarUrl: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_email", ["email"]),

  documents: defineTable({
    title: v.string(),
    parentId: v.optional(v.id("documents")),
    ownerId: v.id("users"),
    content: v.optional(v.string()),
    contentType: v.union(
      v.literal("editor"),
      v.literal("table"),
      v.literal("kanban"),
      v.literal("gallery"),
    ),
    icon: v.optional(v.string()),
    coverUrl: v.optional(v.string()),
    order: v.number(),
    isArchived: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastEditedBy: v.optional(v.id("users")),
  })
    .index("by_owner", ["ownerId"])
    .index("by_parent", ["parentId"])
    .index("by_owner_archived", ["ownerId", "isArchived"]),

  documentBlocks: defineTable({
    documentId: v.id("documents"),
    type: v.union(
      v.literal("text"),
      v.literal("heading1"),
      v.literal("heading2"),
      v.literal("heading3"),
      v.literal("bulletList"),
      v.literal("orderedList"),
      v.literal("taskList"),
      v.literal("blockquote"),
      v.literal("codeBlock"),
      v.literal("divider"),
      v.literal("image"),
    ),
    content: v.string(),
    meta: v.optional(v.any()),
    order: v.number(),
    parentId: v.optional(v.id("documentBlocks")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_document", ["documentId", "order"]),

  tableData: defineTable({
    documentId: v.id("documents"),
    columns: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        type: v.union(
          v.literal("text"),
          v.literal("number"),
          v.literal("date"),
          v.literal("select"),
          v.literal("checkbox"),
        ),
        options: v.optional(v.array(v.string())),
      })
    ),
    rows: v.array(
      v.object({
        id: v.string(),
        cells: v.record(v.string(), v.union(v.string(), v.number(), v.boolean(), v.null())),
        order: v.number(),
      })
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_document", ["documentId"]),

  sessions: defineTable({
    tokenHash: v.string(),
    userId: v.id("users"),
    createdAt: v.number(),
    expiresAt: v.number(),
    lastUsedAt: v.number(),
  })
    .index("by_token", ["tokenHash"])
    .index("by_user", ["userId"]),

  collaboratorSessions: defineTable({
    documentId: v.id("documents"),
    userId: v.id("users"),
    userName: v.string(),
    isActive: v.boolean(),
    lastActiveAt: v.number(),
  })
    .index("by_document", ["documentId"])
    .index("by_user", ["userId"])
    .index("by_document_user", ["documentId", "userId"])
    .index("by_document_active", ["documentId", "isActive", "lastActiveAt"]),

  kanbanColumns: defineTable({
    documentId: v.id("documents"),
    name: v.string(),
    color: v.string(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_document", ["documentId", "order"]),

  kanbanCards: defineTable({
    columnId: v.id("kanbanColumns"),
    title: v.string(),
    description: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_column", ["columnId", "order"]),

  galleryItems: defineTable({
    documentId: v.id("documents"),
    title: v.string(),
    type: v.union(v.literal("document"), v.literal("image"), v.literal("link")),
    preview: v.optional(v.string()),
    url: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_document", ["documentId", "order"]),
});
