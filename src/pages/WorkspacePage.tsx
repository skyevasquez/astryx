import { useCallback, useState } from "react";
import { Outlet, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { AppShell } from "@astryxdesign/core/AppShell";
import { SideNav, SideNavHeading, SideNavSection, SideNavItem } from "@astryxdesign/core/SideNav";
import { TopNav } from "@astryxdesign/core/TopNav";
import { Text } from "@astryxdesign/core/Text";
import { IconButton } from "@astryxdesign/core/IconButton";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import {
  FileText, LayoutGrid, Kanban, Image, LogOut, Plus,
  Trash2, Archive, ChevronRight, ChevronDown, Sun, Moon,
} from "lucide-react";
import type { Doc, Id } from "../../convex/_generated/dataModel";

function getContentTypeIcon(type: string) {
  switch (type) {
    case "table": return LayoutGrid;
    case "kanban": return Kanban;
    case "gallery": return Image;
    default: return FileText;
  }
}

interface NestedItem {
  _id: string;
  title: string;
  icon?: string;
  contentType: string;
  children: NestedItem[];
}

function buildNestedTree(docs: Doc<"documents">[], parentId?: string): NestedItem[] {
  return docs
    .filter((d) => d.parentId === parentId)
    .sort((a, b) => a.order - b.order)
    .map((doc) => ({
      _id: doc._id,
      title: doc.title || "Untitled",
      icon: doc.icon,
      contentType: doc.contentType,
      children: buildNestedTree(docs, doc._id),
    }));
}

function renderSideNavItems(
  items: NestedItem[],
  currentId: string | undefined,
  navigate: (path: string) => void,
  depth: number,
  onMoveDoc: (docId: string, targetId: string, asChild: boolean) => void,
  onArchiveDoc: (docId: string) => void,
): React.ReactNode[] {
  return items.map((item) => {
    const isSelected = currentId === item._id;
    const hasChildren = item.children.length > 0;
    const IconComp = getContentTypeIcon(item.contentType);

    return (
      <div key={item._id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", item._id)}>
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); if (id) onMoveDoc(id, item._id, true); }}
          style={{ display: "flex", alignItems: "center" }}
        >
          <SideNavItem
            label={item.title}
            icon={item.icon ? <span>{item.icon}</span> : <IconComp size={16} />}
            isSelected={isSelected}
            onClick={() => navigate(`/documents/${item._id}`)}
          >
            {hasChildren && renderSideNavItems(item.children, currentId, navigate, depth + 1, onMoveDoc, onArchiveDoc)}
          </SideNavItem>
        </div>
      </div>
    );
  });
}

export default function WorkspacePage() {
  const { user, signOut } = useAuth();
  const { mode, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { id } = useParams();
  const createDocument = useMutation(api.documents.createDocument);
  const updateDocument = useMutation(api.documents.updateDocument);
  const archiveDocument = useMutation(api.documents.archiveDocument);
  const restoreDocument = useMutation(api.documents.restoreDocument);

  const documents = useQuery(api.documents.getAllDocuments, {
    ownerId: user?._id as Id<"users">,
  });

  const archivedDocs = useQuery(api.documents.getArchivedDocuments, {
    ownerId: user?._id as Id<"users">,
  });

  const tree = documents ? buildNestedTree(documents) : [];

  const handleCreateDoc = useCallback(async () => {
    if (!user) return;
    const docId = await createDocument({ title: "Untitled", ownerId: user._id as Id<"users"> });
    navigate(`/documents/${docId}`);
  }, [user, createDocument, navigate]);

  const handleCreateTable = useCallback(async () => {
    if (!user) return;
    const docId = await createDocument({ title: "Untitled Table", ownerId: user._id as Id<"users">, contentType: "table" });
    navigate(`/documents/${docId}`);
  }, [user, createDocument, navigate]);

  const handleCreateKanban = useCallback(async () => {
    if (!user) return;
    const docId = await createDocument({ title: "Untitled Board", ownerId: user._id as Id<"users">, contentType: "kanban" });
    navigate(`/documents/${docId}`);
  }, [user, createDocument, navigate]);

  const handleCreateGallery = useCallback(async () => {
    if (!user) return;
    const docId = await createDocument({ title: "Untitled Gallery", ownerId: user._id as Id<"users">, contentType: "gallery" });
    navigate(`/documents/${docId}`);
  }, [user, createDocument, navigate]);

  const handleArchiveDoc = useCallback(async (docId: string) => {
    await archiveDocument({ documentId: docId as Id<"documents"> });
  }, [archiveDocument]);

  const handleMoveDoc = useCallback(async (docId: string, targetId: string, asChild: boolean) => {
    await updateDocument({
      documentId: docId as Id<"documents">,
      parentId: targetId as Id<"documents">,
    });
  }, [updateDocument]);

  const [showTrash, setShowTrash] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <AppShell
      height="fill"
      variant="elevated"
      sideNav={
        <SideNav
          collapsible
          header={<SideNavHeading heading="Astryx Notes" />}
          topContent={
            <div style={{ padding: "0 8px" }}>
              <DropdownMenu
                button={{ label: "New", icon: Plus, variant: "primary" }}
                items={[
                  { label: "New page", icon: FileText, onClick: handleCreateDoc },
                  { label: "New table", icon: LayoutGrid, onClick: handleCreateTable },
                  { label: "New kanban", icon: Kanban, onClick: handleCreateKanban },
                  { label: "New gallery", icon: Image, onClick: handleCreateGallery },
                ]}
              />
            </div>
          }
          footer={
            <div>
              {/* Archive section */}
              <div style={{ padding: "4px 8px" }}>
                <button
                  onClick={() => setShowTrash(!showTrash)}
                  style={{
                    display: "flex", alignItems: "center", gap: 8, width: "100%",
                    padding: "6px 10px", border: "none", borderRadius: 6,
                    background: "transparent", cursor: "pointer",
                    fontSize: 13, color: "var(--color-text-secondary)",
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = "var(--color-background-hover)"}
                  onMouseOut={(e) => e.currentTarget.style.background = "transparent"}
                >
                  {showTrash ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <Trash2 size={14} />
                  <span>Trash</span>
                  {archivedDocs && archivedDocs.length > 0 && (
                    <span style={{
                      marginLeft: "auto", fontSize: 11,
                      color: "var(--color-text-disabled)",
                      background: "var(--color-background-subtle)",
                      padding: "1px 6px", borderRadius: 8,
                    }}>
                      {archivedDocs.length}
                    </span>
                  )}
                </button>
                {showTrash && archivedDocs && (
                  <div style={{ marginTop: 2 }}>
                    {archivedDocs.length === 0 ? (
                      <Text type="body" color="disabled" size="sm" style={{ padding: "4px 10px" }}>
                        Trash is empty
                      </Text>
                    ) : (
                      archivedDocs.map((doc) => (
                        <div
                          key={doc._id}
                          style={{
                            display: "flex", alignItems: "center", gap: 6,
                            padding: "4px 10px 4px 28px",
                            borderRadius: 4, fontSize: 13,
                            color: "var(--color-text-disabled)",
                          }}
                          onMouseOver={(e) => e.currentTarget.style.background = "var(--color-background-hover)"}
                          onMouseOut={(e) => e.currentTarget.style.background = "transparent"}
                        >
                          <Archive size={12} />
                          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {doc.title || "Untitled"}
                          </span>
                          <button
                            onClick={() => restoreDocument({ documentId: doc._id as Id<"documents"> })}
                            title="Restore"
                            style={{
                              border: "none", background: "transparent",
                              cursor: "pointer", padding: 2,
                              color: "var(--color-text-accent, #4f46e5)",
                              fontSize: 11, fontWeight: 500,
                            }}
                          >
                            Restore
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          }
        >
          <SideNavSection heading="Pages">
            {documents === undefined ? (
              <div style={{ padding: "8px 16px" }}>
                <Text type="body" color="secondary" size="sm">Loading...</Text>
              </div>
            ) : documents.length === 0 ? (
              <div style={{ padding: "8px 16px" }}>
                <Text type="body" color="secondary" size="sm">No pages yet</Text>
              </div>
            ) : (
              renderSideNavItems(tree, id, navigate, 0, handleMoveDoc, handleArchiveDoc)
            )}
          </SideNavSection>
        </SideNav>
      }
      topNav={
        <TopNav
          label="Navigation"
          endContent={
            <div style={{ display: "flex", alignItems: "center", gap: 8, paddingRight: 16 }}>
              <div style={{
                width: 28, height: 28, borderRadius: "50%",
                background: "linear-gradient(135deg, #667eea, #764ba2)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 600, color: "#fff",
              }}>
                {user?.name?.charAt(0)?.toUpperCase() || "U"}
              </div>
              <Text type="body" color="secondary" size="sm">{user?.name}</Text>
              <IconButton variant="ghost" size="sm" icon={mode === "dark" ? <Sun size={16} /> : <Moon size={16} />} tooltip={mode === "dark" ? "Light mode" : "Dark mode"} clickAction={() => toggleTheme()} />
              <IconButton
                variant="ghost" size="sm" icon={<LogOut size={16} />}
                tooltip="Sign out"
                clickAction={() => { signOut(); navigate("/login"); }}
              />
            </div>
          }
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}
