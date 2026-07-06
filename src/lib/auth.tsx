import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

interface User {
  _id: Id<"users">;
  name: string;
  email: string;
  avatarUrl?: string;
}

interface AuthContextValue {
  user: User | null;
  sessionToken: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "astryx_user";
const TOKEN_KEY = "astryx_session";

function parseUser(stored: string): User | null {
  const parsed = JSON.parse(stored);
  if (parsed && typeof parsed._id === "string" && typeof parsed.name === "string") {
    return parsed;
  }
  return null;
}

/** Load (user, token) from localStorage. Both must be present and well-formed,
 * otherwise BOTH are treated as null — preventing an inconsistent boot state
 * (e.g. user present + token null) that would leave a logged-in UI with a
 * dead token. */
function loadAuthState(): { user: User | null; token: string | null } {
  try {
    const storedUser = localStorage.getItem(STORAGE_KEY);
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (!storedUser || !storedToken) {
      // Either side missing → clear both, treat as logged out.
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(TOKEN_KEY);
      return { user: null, token: null };
    }
    const user = parseUser(storedUser);
    if (!user) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(TOKEN_KEY);
      return { user: null, token: null };
    }
    return { user, token: storedToken };
  } catch {
    // Corrupted JSON — clear and return null.
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TOKEN_KEY);
    return { user: null, token: null };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState(loadAuthState);
  const [user, setUser] = useState<User | null>(initial.user);
  const [sessionToken, setSessionToken] = useState<string | null>(initial.token);
  const [isLoading, setIsLoading] = useState(false);
  const signInMut = useMutation(api.auth.signIn);
  const signUpMut = useMutation(api.auth.signUp);
  const signOutMut = useMutation(api.auth.signOut);

  // Mount-only validation: if the server says the session is dead
  // (signOut from another tab, expiry, reap), clear local state so the
  // user isn't left with a logged-in UI and a dead token. `me === undefined`
  // means "still loading" — only act on `null`. `"skip"` keeps logged-out
  // users from firing the query.
  const me = useQuery(api.auth.getMe, sessionToken ? { sessionToken } : "skip");
  useEffect(() => {
    if (sessionToken && me === null) {
      setUser(null);
      setSessionToken(null);
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  }, [sessionToken, me]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setIsLoading(true);
      try {
        const result = await signInMut({ email, password });
        const userData: User = {
          _id: result.userId,
          name: result.name,
          email: result.email,
        };
        setUser(userData);
        setSessionToken(result.sessionToken);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
        localStorage.setItem(TOKEN_KEY, result.sessionToken);
      } finally {
        setIsLoading(false);
      }
    },
    [signInMut]
  );

  const signUp = useCallback(
    async (email: string, password: string, name: string) => {
      setIsLoading(true);
      try {
        // signUp issues a session directly, so we don't re-call signIn.
        const result = await signUpMut({ email, password, name });
        const userData: User = {
          _id: result.userId,
          name: result.name,
          email: result.email,
        };
        setUser(userData);
        setSessionToken(result.sessionToken);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
        localStorage.setItem(TOKEN_KEY, result.sessionToken);
      } finally {
        setIsLoading(false);
      }
    },
    [signUpMut]
  );

  const signOut = useCallback(() => {
    // Best-effort server-side session destroy; don't block local cleanup on it.
    // Fire-and-forget with .catch so a rejection never becomes an unhandled
    // promise rejection (the synchronous try/catch the previous version used
    // cannot catch an awaited/voided Promise).
    if (sessionToken) {
      void signOutMut({ sessionToken }).catch(() => {
        /* best-effort; ignore */
      });
    }
    setUser(null);
    setSessionToken(null);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TOKEN_KEY);
  }, [signOutMut, sessionToken]);

  return (
    <AuthContext.Provider
      value={{ user, sessionToken, isLoading, signIn, signUp, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
