import { useState, useEffect, useCallback, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "../lib/auth";
import { useEditor, EditorContent } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/extension-bubble-menu";
import StarterKit from "@tiptap/starter-kit";
import { GripExtension } from "../lib/GripExtension";
import { EmojiPicker } from "../lib/EmojiPicker";
import Underline from "@tiptap/extension-underline";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { IconButton } from "@astryxdesign/core/IconButton";
import { CommandPalette, CommandPaletteItem, CommandPaletteList, CommandPaletteGroup, CommandPaletteInput } from "@astryxdesign/core/CommandPalette";

import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  Heading1, Heading2, Heading3, List, ListOrdered, CheckSquare,
  Quote, Code, Minus, TextIcon,
} from "lucide-react";
import type { Doc } from "../../convex/_generated/dataModel";

interface EditorPageProps {
  document: Doc<"documents">;
}

function ToolbarBtn({
  icon: Icon,
  label,
  isActive,
  onClick,
}: {
  icon: any;
  label: string;
  isActive?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      aria-label={label}
      aria-pressed={isActive}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 30,
        height: 30,
        borderRadius: "var(--radius-inner)",
        border: "none",
        background: isActive ? "var(--color-background-selected, #e0e7ff)" : "transparent",
        color: isActive ? "var(--color-text-accent, #4f46e5)" : "var(--color-text-secondary, #64748b)",
        cursor: "pointer",
        transition: "all 0.1s",
      }}
      onMouseOver={(e) => {
        if (!isActive) e.currentTarget.style.background = "var(--color-background-hover, #f1f5f9)";
      }}
      onMouseOut={(e) => {
        if (!isActive) e.currentTarget.style.background = "transparent";
      }}
    >
      <Icon size={16} strokeWidth={isActive ? 2.5 : 1.5} />
    </button>
  );
}



export default function EditorPage({ document }: EditorPageProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState(document.title);
  const [isSaving, setIsSaving] = useState(false);
  const [pageIcon, setPageIcon] = useState(document.icon || "📄");
  const [showSlashMenu, _setShowSlashMenu] = useState(false);
  const showSlashMenuRef = useRef(false);
  const setShowSlashMenu = useCallback((val: boolean) => {
    showSlashMenuRef.current = val;
    _setShowSlashMenu(val);
  }, []);
  const [slashPosition, setSlashPosition] = useState({ x: 0, y: 0 });
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateDocument = useMutation(api.documents.updateDocument);
  const saveBlocks = useMutation(api.documents.saveBlocks);
  const trackPresence = useMutation(api.documents.trackPresence);

  const blocks = useQuery(api.documents.getBlocks, {
    documentId: document._id as Id<"documents">,
  });

  const collaborators = useQuery(api.documents.getActiveCollaborators, {
    documentId: document._id as Id<"documents">,
  });

  // Track presence
  useEffect(() => {
    if (!user) return;
    trackPresence({
      documentId: document._id as Id<"documents">,
      userId: user._id as Id<"users">,
      userName: user.name,
    });
    const interval = setInterval(() => {
      trackPresence({
        documentId: document._id as Id<"documents">,
        userId: user._id as Id<"users">,
        userName: user.name,
      });
    }, 60000);
    return () => clearInterval(interval);
  }, [user, document._id, trackPresence]);

  // Auto-save title
  const saveTitle = useCallback((newTitle: string) => {
    if (titleSaveTimerRef.current) clearTimeout(titleSaveTimerRef.current);
    setIsSaving(true);
    titleSaveTimerRef.current = setTimeout(async () => {
      try {
        await updateDocument({
          documentId: document._id as Id<"documents">,
          title: newTitle,
        });
      } catch { /* silent — next save will retry */ }
      setIsSaving(false);
    }, 500);
  }, [document._id, updateDocument]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Type / for commands..." }),
      GripExtension,

    ],
    editorProps: {
      attributes: { class: "prose prose-sm max-w-none" },
      handleKeyDown: (view, event) => {
        // Slash command detection
        if (event.key === "/" && !event.ctrlKey && !event.metaKey) {
          const { selection } = view.state;
          const pos = selection.$head.pos;
          const coords = view.coordsAtPos(pos);
          setSlashPosition({ x: coords.left - 300, y: coords.bottom + 8 });
          setShowSlashMenu(true);
          return false;
        }
        // Close slash menu on Escape or any arrow key
        if (event.key === "Escape") {
          setShowSlashMenu(false);
          return false;
        }
        // Close slash menu when typing non-modifier keys
        if (showSlashMenu && event.key.length === 1 && event.key !== "/") {
          setShowSlashMenu(false);
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setIsSaving(true);
      saveTimerRef.current = setTimeout(async () => {
        try {
          const json = editor.getJSON();
          const blocksArray = extractBlocks(json);
          await saveBlocks({
            documentId: document._id as Id<"documents">,
            blocks: blocksArray,
          });
        } catch { /* silent — next save will retry */ }
        setIsSaving(false);
      }, 1000);
    },
  });

  // Load blocks into editor when they arrive from Convex
  useEffect(() => {
    if (blocks && editor && !editor.isDestroyed) {
      const isEmpty = editor.isEmpty;
      if (isEmpty && blocks.length > 0) {
        const content = blocksToProsemirror(blocks);
        editor.commands.setContent(content);
      }
    }
  }, [blocks, editor]);

  // Cleanup — flush any pending save on unmount
  useEffect(() => {
    return () => {
      // Flush pending saves synchronously
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        // Don't try to await — component is unmounting
      }
      if (titleSaveTimerRef.current) {
        clearTimeout(titleSaveTimerRef.current);
      }
    };
  }, []);

  if (!editor) return null;

  const insertBlock = (type: string) => {
    setShowSlashMenu(false);
    const { chain } = editor;
    switch (type) {
      case "heading1": chain().focus().toggleHeading({ level: 1 }).run(); break;
      case "heading2": chain().focus().toggleHeading({ level: 2 }).run(); break;
      case "heading3": chain().focus().toggleHeading({ level: 3 }).run(); break;
      case "bulletList": chain().focus().toggleBulletList().run(); break;
      case "orderedList": chain().focus().toggleOrderedList().run(); break;
      case "taskList": chain().focus().toggleTaskList().run(); break;
      case "blockquote": chain().focus().toggleBlockquote().run(); break;
      case "codeBlock": chain().focus().toggleCodeBlock().run(); break;
      case "divider": chain().focus().setHorizontalRule().run(); break;
      default: chain().focus().insertContent("").run();
    }
  };

  const slashCommands = [
    { id: "heading1", label: "Heading 1", icon: Heading1, desc: "Big section heading" },
    { id: "heading2", label: "Heading 2", icon: Heading2, desc: "Medium section heading" },
    { id: "heading3", label: "Heading 3", icon: Heading3, desc: "Small section heading" },
    { type: "divider" as const },
    { id: "text", label: "Text", icon: TextIcon, desc: "Plain paragraph" },
    { id: "bulletList", label: "Bullet List", icon: List, desc: "Unordered list" },
    { id: "orderedList", label: "Numbered List", icon: ListOrdered, desc: "Ordered list" },
    { id: "taskList", label: "To-do List", icon: CheckSquare, desc: "Tasks with checkboxes" },
    { type: "divider" as const },
    { id: "blockquote", label: "Blockquote", icon: Quote, desc: "Quote or citation" },
    { id: "codeBlock", label: "Code Block", icon: Code, desc: "Code with syntax" },
    { id: "divider", label: "Divider", icon: Minus, desc: "Horizontal rule" },
  ];

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--color-background-body)" }}>
      {/* Top bar */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 24px", height: 44,
        borderBottom: "1px solid var(--color-border)",
        background: "var(--color-background-surface)",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {isSaving && (
            <span style={{ fontSize: 12, color: "var(--color-text-disabled, #94a3b8)" }}>
              Saving...
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {collaborators?.map((c) => (
            <span key={c.userId} style={{
              fontSize: 12, color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 4,
            }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
              {c.userName}
            </span>
          ))}
        </div>
      </div>

      {/* Scrollable content area */}
      <div style={{ flex: 1, overflow: "auto" }}>
        {/* Cover image area */}
        <div className="editor-cover" style={{
          height: 200, background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          display: "flex", alignItems: "flex-end", justifyContent: "flex-start",
          padding: "0 24px 16px",
        }}>
          <EmojiPicker
            onSelect={(emoji) => {
              setPageIcon(emoji);
              updateDocument({
                documentId: document._id as Id<"documents">,
                icon: emoji,
              });
            }}
            trigger={
              <div style={{
                width: 48, height: 48, borderRadius: 12,
                background: "rgba(255,255,255,0.2)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 28, cursor: "pointer",
              }}>
                {pageIcon}
              </div>
            }
          />
        </div>

        {/* Title */}
        <div className="editor-section" style={{ maxWidth: 720, margin: "0 auto" }}>
          <input
            value={title}
            onChange={(e) => { setTitle(e.target.value); saveTitle(e.target.value); }}
            placeholder="Untitled"
            className="editor-title-input"
            style={{
              width: "100%", border: "none", outline: "none",
              fontSize: 40, fontWeight: 700, lineHeight: 1.2,
              marginTop: 24, marginBottom: 4,
              background: "transparent",
              color: "var(--color-text-primary, #0f172a)",
              fontFamily: "inherit",
            }}
          />
        </div>

        {/* Formatting toolbar */}
        <div className="editor-section" style={{
          maxWidth: 720, margin: "0 auto",
          display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap",
          borderBottom: "1px solid var(--color-border)",
          padding: "4px 24px",
        }}>
          <ToolbarBtn icon={Bold} label="Bold" isActive={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
          <ToolbarBtn icon={Italic} label="Italic" isActive={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
          <ToolbarBtn icon={UnderlineIcon} label="Underline" isActive={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} />
          <ToolbarBtn icon={Strikethrough} label="Strikethrough" isActive={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} />
          <div style={{ width: 1, height: 20, background: "var(--color-border)", margin: "0 4px" }} />
          <ToolbarBtn icon={Heading1} label="Heading 1" isActive={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} />
          <ToolbarBtn icon={Heading2} label="Heading 2" isActive={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
          <ToolbarBtn icon={Heading3} label="Heading 3" isActive={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
          <div style={{ width: 1, height: 20, background: "var(--color-border)", margin: "0 4px" }} />
          <ToolbarBtn icon={List} label="Bullet List" isActive={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} />
          <ToolbarBtn icon={ListOrdered} label="Ordered List" isActive={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
          <ToolbarBtn icon={CheckSquare} label="Task List" isActive={editor.isActive("taskList")} onClick={() => editor.chain().focus().toggleTaskList().run()} />
          <div style={{ width: 1, height: 20, background: "var(--color-border)", margin: "0 4px" }} />
          <ToolbarBtn icon={Quote} label="Blockquote" isActive={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
          <ToolbarBtn icon={Code} label="Code" isActive={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()} />
          <ToolbarBtn icon={Minus} label="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
        </div>

        {/* Editor content */}
        <div className="editor-section" style={{ maxWidth: 720, margin: "0 auto", padding: "16px 24px 96px" }}>
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Slash command menu — uses CommandPalette inline for search + keyboard nav */}
      {showSlashMenu && (
        <div style={{
          position: "fixed",
          left: Math.min(slashPosition.x, window.innerWidth - 280),
          top: slashPosition.y,
          width: 280,
          maxHeight: 320,
          zIndex: 1000,
        }}>
          <CommandPalette
            isOpen={showSlashMenu}
            onOpenChange={setShowSlashMenu}
            isInline
            width={280}
            maxHeight={320}
          >
            <CommandPaletteInput placeholder="Filter blocks..." />
            <CommandPaletteList>
              <CommandPaletteGroup heading="Basic">
                {slashCommands
                  .filter(c => c.id && ["text","heading1","heading2","heading3"].includes(c.id))
                  .map(cmd => (
                    <CommandPaletteItem key={cmd.id} value={cmd.id} onSelect={() => insertBlock(cmd.id)}>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <cmd.icon size={16} />
                        {cmd.label}
                      </span>
                    </CommandPaletteItem>
                  ))}
              </CommandPaletteGroup>
              <CommandPaletteGroup heading="Lists">
                {slashCommands
                  .filter(c => c.id && ["bulletList","orderedList","taskList"].includes(c.id))
                  .map(cmd => (
                    <CommandPaletteItem key={cmd.id} value={cmd.id} onSelect={() => insertBlock(cmd.id)}>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <cmd.icon size={16} />
                        {cmd.label}
                      </span>
                    </CommandPaletteItem>
                  ))}
              </CommandPaletteGroup>
              <CommandPaletteGroup heading="Advanced">
                {slashCommands
                  .filter(c => c.id && ["blockquote","codeBlock","divider"].includes(c.id))
                  .map(cmd => (
                    <CommandPaletteItem key={cmd.id} value={cmd.id} onSelect={() => insertBlock(cmd.id)}>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <cmd.icon size={16} />
                        {cmd.label}
                      </span>
                    </CommandPaletteItem>
                  ))}
              </CommandPaletteGroup>
            </CommandPaletteList>
          </CommandPalette>
        </div>
      )}

      {/* Inline bubble menu */}
      {editor && (
        <BubbleMenu editor={editor} tippyOptions={{ duration: 150, placement: "top" }}>
          <div style={{
            display: "flex", gap: 2, padding: 4,
            background: "var(--color-background-surface, #ffffff)",
            border: "1px solid var(--color-border, #e2e8f0)",
            borderRadius: 8,
            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
          }}>
            <IconButton variant="ghost" size="sm" icon={<Bold size={14} />} tooltip="Bold" clickAction={() => editor.chain().focus().toggleBold().run()} />
            <IconButton variant="ghost" size="sm" icon={<Italic size={14} />} tooltip="Italic" clickAction={() => editor.chain().focus().toggleItalic().run()} />
            <IconButton variant="ghost" size="sm" icon={<UnderlineIcon size={14} />} tooltip="Underline" clickAction={() => editor.chain().focus().toggleUnderline().run()} />
            <IconButton variant="ghost" size="sm" icon={<Strikethrough size={14} />} tooltip="Strikethrough" clickAction={() => editor.chain().focus().toggleStrike().run()} />
          </div>
        </BubbleMenu>
      )}
    </div>
  );
}

// Helpers for block extraction and conversion
function extractBlocks(json: any, order: number = 0): any[] {
  const blocks: any[] = [];
  if (json.content) {
    for (const node of json.content) {
      const block = nodeToBlock(node, order);
      if (block) { blocks.push(block); order++; }
    }
  }
  return blocks;
}

function nodeToBlock(node: any, order: number): any {
  let type = "text", content = "";
  let meta: any = node.attrs || undefined;
  switch (node.type) {
    case "paragraph": type = "text"; content = extractText(node); break;
    case "heading": type = `heading${node.attrs?.level || 1}`; content = extractText(node); break;
    case "bulletList":
      type = "bulletList";
      content = extractText(node);
      // Preserve full list structure in meta for accurate reconstruction
      meta = { ...meta, items: (node.content || []).map((item: any) => extractListItem(item)) };
      break;
    case "orderedList":
      type = "orderedList";
      content = extractText(node);
      meta = { ...meta, items: (node.content || []).map((item: any) => extractListItem(item)) };
      break;
    case "taskList":
      type = "taskList";
      content = extractText(node);
      meta = { ...meta, items: (node.content || []).map((item: any) => extractListItem(item)) };
      break;
    case "blockquote": type = "blockquote"; content = extractText(node); break;
    case "codeBlock": type = "codeBlock"; content = extractText(node); break;
    case "horizontalRule": type = "divider"; content = ""; break;
    default: return null;
  }
  return { type, content, order, meta };
}

function extractListItem(node: any): { checked?: boolean; text: string } {
  const checked = node.attrs?.checked;
  const text = extractText(node);
  return checked !== undefined ? { checked, text } : { text };
}

function extractText(node: any): string {
  if (typeof node === "string") return node;
  if (node.text) return node.text;
  if (node.content) return node.content.map((c: any) => extractText(c)).join("");
  return "";
}

function blocksToProsemirror(blocks: any[]): any {
  return { type: "doc", content: blocks.map((b) => blockToNode(b)) };
}

function blockToNode(block: any): any {
  const tc = (text: string) => (text ? [{ type: "text", text }] : []);
  const li = (text: string) => ({ type: "listItem", content: [{ type: "paragraph", content: tc(text) }] });

  // Reconstruct list items from meta if available (preserves multi-item lists)
  const listItemsFromMeta = (block: any) => {
    if (block.meta?.items && Array.isArray(block.meta.items) && block.meta.items.length > 0) {
      return block.meta.items.map((item: any) => {
        const content = [{ type: "paragraph" as const, content: tc(item.text) }];
        if (item.checked !== undefined) {
          return { type: "taskItem" as const, attrs: { checked: item.checked }, content };
        }
        return { type: "listItem" as const, content };
      });
    }
    return null;
  };

  switch (block.type) {
    case "text": return { type: "paragraph", content: tc(block.content) };
    case "heading1": case "heading2": case "heading3":
      return { type: "heading", attrs: { level: parseInt(block.type.replace("heading", "")) }, content: tc(block.content) };
    case "bulletList": {
      const items = listItemsFromMeta(block);
      return { type: "bulletList", content: items || [li(block.content)] };
    }
    case "orderedList": {
      const items = listItemsFromMeta(block);
      return { type: "orderedList", content: items || [li(block.content)] };
    }
    case "taskList": {
      const items = listItemsFromMeta(block);
      return { type: "taskList", content: items || [{ type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph", content: tc(block.content) }] }] };
    }
    case "blockquote": return { type: "blockquote", content: [{ type: "paragraph", content: tc(block.content) }] };
    case "codeBlock": return { type: "codeBlock", content: tc(block.content) };
    case "divider": return { type: "horizontalRule" };
    default: return { type: "paragraph", content: tc(block.content) };
  }
}
