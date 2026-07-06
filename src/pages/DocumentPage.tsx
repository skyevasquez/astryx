import { useParams } from "react-router-dom";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "../lib/auth";
import type { Id } from "../../convex/_generated/dataModel";
import { Center } from "@astryxdesign/core/Center";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Spinner } from "@astryxdesign/core/Spinner";
import { useNavigate } from "react-router-dom";
import EditorPage from "./EditorPage";
import TableView from "./TableView";
import KanbanView from "./KanbanView";
import GalleryView from "./GalleryView";

export default function DocumentPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const createDocument = useMutation(api.documents.createDocument);

  // Always call hooks unconditionally — before any early return
  const document = useQuery(
    api.documents.getDocument,
    id ? { documentId: id as Id<"documents"> } : "skip"
  );

  // If no document is selected, show a rich welcome screen
  if (!id) {
    return (
      <Center axis="both" style={{ height: "100%", background: "var(--color-background-body)" }}>
        <Stack gap="5" style={{ textAlign: "center", maxWidth: 460 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 16,
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto",
            fontSize: 28,
          }}>
            ✨
          </div>
          <Text type="display-2" weight="bold" className="responsive-h2">
            Welcome to Astryx Notes
          </Text>
          <Text type="body" color="secondary" style={{ lineHeight: 1.6 }}>
            Your collaborative workspace for docs, tables, kanban boards, and galleries.
            Create a new page to get started, or select one from the sidebar.
          </Text>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 8 }}>
            <Button
              variant="primary"
              label="New Page"
              onClick={async () => {
                if (!user) return;
                const docId = await createDocument({
                  title: "Untitled",
                  ownerId: user._id as Id<"users">,
                });
                navigate(`/documents/${docId}`);
              }}
            />
            <Button
              variant="secondary"
              label="New Table"
              onClick={async () => {
                if (!user) return;
                const docId = await createDocument({
                  title: "Untitled Table",
                  ownerId: user._id as Id<"users">,
                  contentType: "table",
                });
                navigate(`/documents/${docId}`);
              }}
            />
          </div>
        </Stack>
      </Center>
    );
  }

  if (document === undefined) {
    return (
      <Center axis="both" style={{ height: "100%" }}>
        <Spinner size="lg" />
      </Center>
    );
  }

  if (!document) {
    return (
      <Center axis="both" style={{ height: "100%" }}>
        <Text type="body" color="secondary">Document not found</Text>
      </Center>
    );
  }

  // Route to the appropriate view based on contentType
  switch (document.contentType) {
    case "table":
      return <TableView document={document} />;
    case "kanban":
      return <KanbanView document={document} />;
    case "gallery":
      return <GalleryView document={document} />;
    default:
      return <EditorPage document={document} />;
  }
}
