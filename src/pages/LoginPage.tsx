import { useState, FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { Banner } from "@astryxdesign/core/Banner";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) { setError("Email is required"); return; }
    if (!password) { setError("Password is required"); return; }
    setLoading(true);
    try {
      await signIn(email, password);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Failed to sign in");
    } finally {
      setLoading(false);
    }
  };

  const brandPanel = (
    <div style={{
      flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
      padding: 40, color: "#fff",
      background: "linear-gradient(135deg, #667eea 0%, #764ba2 50%, #1e1b4b 100%)",
    }}>
      <div style={{ maxWidth: 400 }}>
        <div style={{
          width: 56, height: 56, borderRadius: 14,
          background: "rgba(255,255,255,0.2)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 26, marginBottom: 24,
          backdropFilter: "blur(8px)",
        }}>
          ✨
        </div>
        <Text type="display-2" weight="bold" style={{ color: "#fff", marginBottom: 12 }}>
          Astryx Notes
        </Text>
        <Text type="body" style={{ color: "rgba(255,255,255,0.7)", lineHeight: 1.7 }}>
          Your collaborative workspace for documents, tables, kanban boards, and galleries.
        </Text>
        <div style={{ marginTop: 32, display: "flex", gap: 12, flexWrap: "wrap" }}>
          {["Docs", "Tables", "Kanban", "Gallery"].map((label) => (
            <div key={label} style={{
              padding: "6px 14px", borderRadius: 8,
              background: "rgba(255,255,255,0.1)",
              fontSize: 13, fontWeight: 500,
            }}>
              {label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const formPanel = (
    <div style={{
      flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
      padding: 40,
    }}>
      <div style={{ width: "100%", maxWidth: 400 }}>
        <form onSubmit={handleSubmit}>
          <Stack gap="4">
            <Text type="display-2" weight="bold" style={{ marginBottom: 4 }}>
              Welcome back
            </Text>
            <Text type="body" color="secondary" style={{ marginBottom: 16 }}>
              Sign in to your workspace
            </Text>
            {error && <Banner status="error">{error}</Banner>}
            <TextInput label="Email" type="email" placeholder="you@example.com" value={email} onChange={setEmail} />
            <TextInput label="Password" type="password" placeholder="Enter your password" value={password} onChange={setPassword} />
            <Button variant="primary" label={loading ? "Signing in..." : "Sign In"} type="submit" isDisabled={loading} style={{ marginTop: 8 }} />
            <Text type="body" color="secondary" as="p" style={{ textAlign: "center" }}>
              Don't have an account?{" "}
              <Link to="/signup" style={{ color: "var(--color-text-accent, #4f46e5)", textDecoration: "none", fontWeight: 500 }}>
                Sign up
              </Link>
            </Text>
          </Stack>
        </form>
      </div>
    </div>
  );

  return (
    <div className="auth-split" style={{ minHeight: "100dvh", background: "var(--color-background-body)" }}>
      {formPanel}
      {brandPanel}
    </div>
  );
}
