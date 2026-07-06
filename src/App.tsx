import { Routes, Route, Navigate, Link } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Center } from "@astryxdesign/core/Center";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import LoginPage from "./pages/LoginPage";
import SignUpPage from "./pages/SignUpPage";
import WorkspacePage from "./pages/WorkspacePage";
import DocumentPage from "./pages/DocumentPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <Center axis="both" style={{ height: "100vh" }}>
        <Spinner size="lg" />
      </Center>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <Center axis="both" style={{ height: "100vh" }}>
        <Spinner size="lg" />
      </Center>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function NotFound() {
  return (
    <Center axis="both" style={{ height: "100vh", background: "var(--color-background-body)" }}>
      <Stack gap="3" style={{ textAlign: "center" }}>
        <Text type="display-3" weight="bold">404</Text>
        <Text type="body" color="secondary">This page doesn't exist.</Text>
        <Link to="/" style={{ color: "var(--color-text-accent)", marginTop: 8, textDecoration: "none" }}>Go home</Link>
      </Stack>
    </Center>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicRoute>
            <SignUpPage />
          </PublicRoute>
        }
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <WorkspacePage />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/documents" replace />} />
        <Route path="documents" element={<DocumentPage />} />
        <Route path="documents/:id" element={<DocumentPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
