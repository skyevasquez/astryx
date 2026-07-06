import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getSessionUser, hashToken, SESSION_TTL_MS } from "./authHelpers";

function generateSalt(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(salt + ":" + password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return salt + ":" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt] = storedHash.split(":");
  const computed = await hashPassword(password, salt);
  return storedHash === computed;
}

/**
 * Create a new session for a user. Returns the RAW token (the caller must hand
 * it to the client); only the SHA-256 hash is persisted in the `sessions`
 * table.
 */
async function createSession(ctx: any, userId: Id<"users">): Promise<string> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const tokenHash = await hashToken(token);
  const now = Date.now();
  await ctx.db.insert("sessions", {
    tokenHash,
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    lastUsedAt: now,
  });
  return token;
}

export const signUp = mutation({
  args: {
    email: v.string(),
    password: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();

    if (existing) {
      throw new Error("Email already in use");
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(args.password, salt);
    const userId = await ctx.db.insert("users", {
      email: args.email,
      name: args.name,
      passwordHash,
      createdAt: Date.now(),
    });

    const sessionToken = await createSession(ctx, userId);

    return {
      userId,
      name: args.name,
      email: args.email,
      sessionToken,
    };
  },
});

export const signIn = mutation({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();

    if (!user) {
      throw new Error("Invalid email or password");
    }

    const valid = await verifyPassword(args.password, user.passwordHash);
    if (!valid) {
      throw new Error("Invalid email or password");
    }

    const sessionToken = await createSession(ctx, user._id);

    return {
      userId: user._id,
      name: user.name,
      email: user.email,
      sessionToken,
    };
  },
});

export const signOut = mutation({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const tokenHash = await hashToken(args.sessionToken);
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
      .first();
    // Idempotent: no-op if the session is already gone / never existed.
    // Using .first() (not .unique()) so a duplicate tokenHash row (from a
    // bug/race/manual edit) doesn't make signOut throw and lock the user out.
    if (session) {
      await ctx.db.delete(session._id);
    }
  },
});

export const getMe = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getSessionUser(ctx, args.sessionToken);
    if (!user) return null;
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
    };
  },
});

export const getUser = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) return null;
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    };
  },
});

export const verifyAuth = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    return !!user;
  },
});
