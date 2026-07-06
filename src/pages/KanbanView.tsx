import { useState, useEffect, useCallback } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "../lib/auth";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Plus, Trash2, Edit3 } from "lucide-react";
import type { Doc } from "../../convex/_generated/dataModel";

interface KanbanProps {
  document: Doc<"documents">;
}

const COLORS = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#6366f1", "#14b8a6", "#f97316"];

function KanbanColumn({ col, onMoveCard, documentId }: { col: any; onMoveCard: (cardId: string, toColId: string) => void; documentId: string }) {
  const [newText, setNewText] = useState("");
  const [editingCard, setEditingCard] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const createCard = useMutation(api.views.createKanbanCard);
  const updateCard = useMutation(api.views.updateKanbanCard);
  const deleteCard = useMutation(api.views.deleteKanbanCard);
  const deleteColumn = useMutation(api.views.deleteKanbanColumn);

  const cards = useQuery(api.views.getKanbanCards, {
    columnId: col._id as Id<"kanbanColumns">,
  });

  const handleAddCard = async () => {
    const title = newText.trim();
    if (!title) return;
    await createCard({
      columnId: col._id as Id<"kanbanColumns">,
      title,
      order: cards ? cards.length : 0,
    });
    setNewText("");
  };

  return (
    <div style={{
      width: 280, minWidth: 280, flexShrink: 0,
      background: "var(--color-background-section, #f1f5f9)",
      borderRadius: 12, display: "flex", flexDirection: "column",
      maxHeight: "100%",
    }}>
      <div style={{ padding: "12px 14px 8px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: col.color }} />
          <Text type="body" weight="semibold" size="sm">{col.name}</Text>
          <span style={{ fontSize: 11, color: "var(--color-text-disabled)", background: "var(--color-background-subtle)", padding: "1px 6px", borderRadius: 10 }}>
            {cards?.length || 0}
          </span>
        </div>
        <IconButton variant="ghost" size="sm" icon={<Trash2 size={14} />}
          clickAction={async () => { await deleteColumn({ columnId: col._id as Id<"kanbanColumns"> }); }} />
      </div>

      <div style={{ flex: 1, overflow: "auto", padding: "0 8px 8px", display: "flex", flexDirection: "column", gap: 6 }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const cardId = e.dataTransfer.getData("text/plain"); if (cardId) onMoveCard(cardId, col._id); }}>
        {cards?.map((card: any) => (
          <div key={card._id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", card._id)}
            style={{ background: "var(--color-background-surface)", border: "1px solid var(--color-border)", borderRadius: 8, padding: "10px 12px", cursor: "grab", boxShadow: "0 1px 2px rgba(0,0,0,0.04)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 4 }}>
              {editingCard === card._id ? (
                <input autoFocus value={editTitle} onChange={(e) => setEditTitle(e.target.value)}
                  onBlur={async () => { await updateCard({ cardId: card._id as Id<"kanbanCards">, title: editTitle }); setEditingCard(null); }}
                  onKeyDown={async (e) => { if (e.key === "Enter") { await updateCard({ cardId: card._id as Id<"kanbanCards">, title: editTitle }); setEditingCard(null); } }}
                  style={{ border: "1px solid #3b82f6", outline: "none", borderRadius: 4, padding: "2px 4px", fontSize: 13, width: "100%" }} />
              ) : (
                <Text type="body" size="sm" style={{ flex: 1 }}>{card.title}</Text>
              )}
              <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                <IconButton variant="ghost" size="sm" icon={<Edit3 size={12} />} clickAction={() => { setEditingCard(card._id); setEditTitle(card.title); }} />
                <IconButton variant="ghost" size="sm" icon={<Trash2 size={12} />}
                  clickAction={async () => { await deleteCard({ cardId: card._id as Id<"kanbanCards"> }); }} />
              </div>
            </div>
          </div>
        ))}

        <div style={{ padding: "4px 0" }}>
          <div style={{ display: "flex", gap: 4 }}>
            <input placeholder="+ Add card" value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddCard(); } }}
              style={{ flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 13, padding: "4px 0" }} />
            {newText.trim() && <Button variant="primary" size="sm" label="Add" onClick={handleAddCard} />}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function KanbanView({ document }: KanbanProps) {
  const { user } = useAuth();
  const columns = useQuery(api.views.getKanbanColumns, { documentId: document._id as Id<"documents"> });
  const createColumn = useMutation(api.views.createKanbanColumn);
  const updateCard = useMutation(api.views.updateKanbanCard);
  const trackPresence = useMutation(api.documents.trackPresence);

  useEffect(() => {
    if (!user) return;
    trackPresence({ documentId: document._id as Id<"documents">, userId: user._id as Id<"users">, userName: user.name });
  }, [user, document._id, trackPresence]);

  useEffect(() => {
    if (!columns || columns.length > 0) return;
    createColumn({ documentId: document._id as Id<"documents">, name: "Backlog", color: COLORS[0], order: 0 });
    createColumn({ documentId: document._id as Id<"documents">, name: "To Do", color: COLORS[1], order: 1 });
    createColumn({ documentId: document._id as Id<"documents">, name: "In Progress", color: COLORS[2], order: 2 });
    createColumn({ documentId: document._id as Id<"documents">, name: "Done", color: COLORS[3], order: 3 });
  }, [columns]);

  const handleAddColumn = useCallback(async () => {
    await createColumn({
      documentId: document._id as Id<"documents">,
      name: "New Column",
      color: COLORS[columns ? columns.length % COLORS.length : 0],
      order: columns ? columns.length : 0,
    });
  }, [createColumn, document._id, columns]);

  const handleMoveCard = useCallback(async (cardId: string, toColId: string) => {
    await updateCard({ cardId: cardId as Id<"kanbanCards">, columnId: toColId as Id<"kanbanColumns"> });
  }, [updateCard]);

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--color-background-body)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 24px", borderBottom: "1px solid var(--color-border)", background: "var(--color-background-surface)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Text type="body" weight="semibold">{document.title}</Text>
          <Badge variant="blue" label="Kanban" />
        </div>
        <Button variant="secondary" size="sm" label="Add Column" icon={Plus} onClick={handleAddColumn} />
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: 24, display: "flex", gap: 16, alignItems: "flex-start" }}>
        {columns?.map((col: any) => (
          <KanbanColumn key={col._id} col={col} onMoveCard={handleMoveCard} documentId={document._id} />
        ))}
        <button onClick={handleAddColumn} style={{
          width: 280, minWidth: 280, flexShrink: 0, border: "2px dashed var(--color-border)", borderRadius: 12, padding: 24,
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", background: "transparent",
          color: "var(--color-text-disabled)", fontSize: 14,
        }}>
          <Plus size={18} /> New Column
        </button>
      </div>
    </div>
  );
}
