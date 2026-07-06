import { useState, FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { Banner } from "@astryxdesign/core/Banner";

export default function SignUpPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) { setError("All fields are required"); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters"); return; }
    setError("");
    setLoading(true);
    try {
      await signUp(email, password, name);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Failed to sign up");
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
          🚀
        </div>
        <Text type="display-2" weight="bold" style={{ color: "#fff", marginBottom: 12 }}>
          Get Started
        </Text>
        <Text type="body" style={{ color: "rgba(255,255,255,0.7)", lineHeight: 1.7 }}>
          Create your workspace and start collaborating in real-time.
        </Text>
        <div style={{ marginTop: 32, display: "flex", flexDirection: "column", gap: 12 }}>
          {[
            { title: "Real-time sync", desc: "Changes appear instantly for all collaborators" },
            { title: "Rich block editor", desc: "Write with headings, lists, tasks, and more" },
            { title: "Database views", desc: "Tables, kanban boards, and gallery views" },
          ].map((item) => (
            <div key={item.title} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "rgba(255,255,255,0.5)", marginTop: 8, flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 500, marginBottom: 2 }}>{item.title}</div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)" }}>{item.desc}</div>
              </div>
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
              Create account
            </Text>
            <Text type="body" color="secondary" style={{ marginBottom: 16 }}>
              Get started with Astryx Notes
            </Text>
            {error && <Banner status="error">{error}</Banner>}
            <TextInput label="Name" placeholder="Your name" value={name} onChange={setName} />
            <TextInput label="Email" type="email" placeholder="you@example.com" value={email} onChange={setEmail} />
            <TextInput label="Password" type="password" placeholder="At least 6 characters" value={password} onChange={setPassword} />
            <Button variant="primary" label={loading ? "Creating account..." : "Create Account"} type="submit" isDisabled={loading} style={{ marginTop: 8 }} />
            <Text type="body" color="secondary" as="p" style={{ textAlign: "center" }}>
              Already have an account?{" "}
              <Link to="/login" style={{ color: "var(--color-text-accent, #4f46e5)", textDecoration: "none", fontWeight: 500 }}>
                Sign in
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
