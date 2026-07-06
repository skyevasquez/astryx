import { useState, useEffect, useCallback } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "../lib/auth";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { TextInput } from "@astryxdesign/core/TextInput";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Center } from "@astryxdesign/core/Center";
import { Plus, Image, FileText, Trash2, ExternalLink } from "lucide-react";
import type { Doc } from "../../convex/_generated/dataModel";

interface GalleryProps {
  document: Doc<"documents">;
}

export default function GalleryView({ document }: GalleryProps) {
  const { user } = useAuth();
  const [newTitle, setNewTitle] = useState("");

  const items = useQuery(api.views.getGalleryItems, { documentId: document._id as Id<"documents"> });
  const createItem = useMutation(api.views.createGalleryItem);
  const deleteItem = useMutation(api.views.deleteGalleryItem);
  const trackPresence = useMutation(api.documents.trackPresence);

  useEffect(() => {
    if (!user) return;
    trackPresence({ documentId: document._id as Id<"documents">, userId: user._id as Id<"users">, userName: user.name });
  }, [user, document._id, trackPresence]);

  const addItem = useCallback(async () => {
    if (!newTitle.trim()) return;
    await createItem({
      documentId: document._id as Id<"documents">,
      title: newTitle,
      type: "document",
      order: items ? items.length : 0,
    });
    setNewTitle("");
  }, [newTitle, createItem, document._id, items]);

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--color-background-body)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 24px", borderBottom: "1px solid var(--color-border)", background: "var(--color-background-surface)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Text type="body" weight="semibold">{document.title}</Text>
          <Badge variant="blue" label="Gallery" />
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <TextInput label="New item" placeholder="Item title..." value={newTitle} onChange={setNewTitle} isLabelHidden size="sm" />
          <Button variant="primary" size="sm" label="Add" icon={Plus} onClick={addItem} />
        </div>
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: 24 }}>
        {!items || items.length === 0 ? (
          <Center axis="both" style={{ height: "100%" }}>
            <div style={{ textAlign: "center" }}>
              <Image size={40} style={{ color: "var(--color-text-disabled)" }} />
              <Text type="body" color="secondary" style={{ marginTop: 8 }}>No items yet. Add your first one!</Text>
            </div>
          </Center>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
            {items.map((item: any) => (
              <div key={item._id} className="gallery-card"
                style={{ background: "var(--color-background-surface)", border: "1px solid var(--color-border)", borderRadius: 12, overflow: "hidden", cursor: "pointer", transition: "box-shadow 0.15s, transform 0.15s" }}>
                <div style={{ height: 140, background: item.type === "image" && item.preview ? `url(${item.preview}) center/cover` : "linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {item.type === "document" && <FileText size={32} style={{ color: "rgba(0,0,0,0.12)" }} />}
                  {item.type === "link" && <ExternalLink size={32} style={{ color: "rgba(0,0,0,0.12)" }} />}
                </div>
                <div style={{ padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <Text type="body" size="sm" weight="medium">{item.title}</Text>
                    <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
                      <Text type="body" color="secondary" size="xs">{item.type}</Text>
                      <Text type="body" color="disabled" size="xs">{new Date(item.createdAt).toLocaleDateString()}</Text>
                    </div>
                  </div>
                  <IconButton variant="ghost" size="sm" icon={<Trash2 size={14} />}
                    clickAction={async () => { await deleteItem({ itemId: item._id as Id<"galleryItems"> }); }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
