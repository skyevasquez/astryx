# Astryx Notes → Notion Transformation Plan

**Goal:** Make the frontend look and feel like Notion while using Astryx components natively — no fighting the design system, no custom CSS wars, no wrapper components that hide Astryx behind abstractions.

**Guiding principle:** Astryx is Meta's internal design system that powered 13,000+ apps. It has 150+ components that directly map to Notion features (CommandPalette, TreeList, Toolbar, Table, HoverCard, etc.). Every feature below uses an existing Astryx component — no exceptions except the emoji picker (composed from Popover + Grid) and drag-and-drop (third-party library).

---

## Phase 0 — Quick Wins (Day 1)

These are small, high-impact changes that dramatically improve feel with minimal code.

### 0.1 — Sidebar: Use `TreeList` Instead of Manual SideNavItem Recursion

**Why:** The current sidebar only supports 2 levels of nesting hardcoded in JSX. Notion supports unlimited nesting. `TreeList` from Astryx is purpose-built for this and handles arbitrary depth, collapse/expand, indentation, and branch connectors.

**What:**
```tsx
// Instead of recursive SideNavItem — use TreeList
<TreeList
  items={buildTreeItems(documents)}
  density="compact"
/>
```

**Astryx component:** `TreeList` (accepts recursive `items` array with `children`, `isExpanded`, `id`, `label`, `icon`)

**Files affected:** `WorkspacePage.tsx` — replace `renderSideNavItems` + manual recursion with `TreeList`

**Diff:** ~30 lines changed, dramatic UX improvement

---

### 0.2 — Block Drag Handles via `@tiptap/extension-grip`

**Why:** Notion's most distinctive editor feature — a `⋮⋮` handle appears on hover for every block. Clicking it opens a block action menu (duplicate, delete, turn into, move up/down).

**What:** Install `@tiptap/extension-grip-mark` (or build a lightweight custom extension) that:
1. Renders a grip icon on the left margin on hover
2. Clicking the grip opens a `Popover` with block actions
3. Drag-to-reorder uses the grip as the drag handle

**Astryx components:** `Popover`, `DropdownMenu` for the action menu

**External dep:** `@tiptap/extension-grip` or `react-beautiful-dnd` / `dnd-kit` for drag-and-drop

**Files affected:** `EditorPage.tsx` — add extension + grip action menu component

---

### 0.3 — Slash Command Menu: Switch to `CommandPalette`

**Why:** The current slash menu is a raw `<div>` with inline-styled buttons. It doesn't support keyboard navigation, search filtering, or categories. `CommandPalette` is built for this exact pattern with search, keyboard nav, icons, groups, and footer hints.

**What:**
```tsx
const slashCommands = [
  {
    id: "basic",
    label: "Basic Blocks",
    items: [
      { id: "text", label: "Text", icon: TextIcon, description: "Plain paragraph" },
      { id: "heading1", label: "Heading 1", icon: Heading1, description: "Big section heading" },
      ...
    ]
  },
  {
    id: "lists",
    label: "Lists",
    items: [
      { id: "bulletList", label: "Bullet List", icon: List, description: "Unordered list" },
      ...
    ]
  }
];

<CommandPalette
  searchSource={slashCommands}
  onSelect={(item) => insertBlock(item.id)}
  isOpen={showSlashMenu}
  onOpenChange={setShowSlashMenu}
  placeholder="Filter blocks..."
/>
```

**Astryx component:** `CommandPalette` (+ `CommandPaletteInput`, `CommandPaletteList`, `CommandPaletteGroup`, `CommandPaletteItem`, `CommandPaletteFooter`)

**Files affected:** `EditorPage.tsx` — replace custom slash menu with CommandPalette

---

### 0.4 — Page Icon: Add Emoji Picker Trigger

**Why:** The page icon is a static `📄` in the cover area. Notion lets you click it to pick any emoji.

**What:** Wrap the icon in a `Popover` trigger. Inside the `Popover`, render a grid of common emoji categories using `TabList` for category switching and `Grid` for the emoji grid.

```tsx
<Popover placement="below" alignment="start">
  <IconButton variant="ghost" size="sm" icon={<span>📄</span>} />
  <EmojiPicker onSelect={(emoji) => updateIcon(emoji)} />
</Popover>
```

**Astryx components:** `Popover`, `TabList` (for emoji categories), `Grid` (for emoji grid), `TextInput` (for search)

**Files affected:** `EditorPage.tsx` — replace static icon with Popover trigger

---

## Phase 1 — Sidebar Overhaul (Days 2-3)

### 1.1 — Page Tree with `TreeList`

Replace the custom `renderSideNavItems` + `SideNavItem` recursion with `TreeList`:

```tsx
function buildTreeItems(docs: Doc<"documents">[]): TreeListItemData[] {
  const children = (parentId?: string) =>
    docs.filter(d => d.parentId === parentId)
      .sort((a, b) => a.order - b.order)
      .map(doc => ({
        id: doc._id,
        label: doc.title || "Untitled",
        icon: doc.icon || getContentTypeIcon(doc.contentType),
        isExpanded: true,
        children: children(doc._id),
      }));
  return children(undefined);
}
```

**Benefits over current approach:**
- Unlimited nesting depth (recursive data, not hardcoded JSX)
- Built-in collapse/expand with triangle toggle
- Branch connector lines
- `density="compact"` matches Notion's tight sidebar spacing
- Keyboard navigation with arrow keys (via `useTreeFocus`)

### 1.2 — Favorites Section

Add an `isFavorite` field to the `documents` schema and a "Favorites" section above "Pages" in the sidebar.

```tsx
<SideNavSection heading="Favorites">
  <TreeList items={favoriteItems} density="compact" />
</SideNavSection>
<SideNavSection heading="Pages">
  <TreeList items={pageItems} density="compact" />
</SideNavSection>
```

**Schema change:** Add `isFavorite: v.boolean()` to `documents`

### 1.3 — Page Quick Search

Add a search input at the top of the sidebar using `TextInput` with a search icon. Filter the tree in real-time. For full Cmd+K, use `CommandPalette` as a global dialog.

```tsx
<TextInput
  label="Search pages"
  placeholder="Quick find..."
  value={query}
  onChange={setQuery}
  isLabelHidden
  startIcon={<Search size={16} />}
/>
```

**Astryx components:** `TextInput` with `startIcon`, `CommandPalette` for global search

### 1.4 — Context Menu: Add All Notion Actions

The right-click context menu on sidebar pages currently only has "Archive". Add:
- Rename (inline edit)
- Duplicate
- Copy link
- Move to (nested tree selector)
- Favorites toggle
- Delete (archive)

```tsx
<ContextMenu items={[
  { label: "Rename", icon: Edit3, onClick: () => startRename(item._id) },
  { label: "Duplicate", icon: Copy, onClick: () => duplicate(item._id) },
  { label: "Copy link", icon: Link, onClick: () => copyLink(item._id) },
  { type: "divider" },
  { label: item.isFavorite ? "Remove from Favorites" : "Add to Favorites", icon: item.isFavorite ? Star : Star, onClick: () => toggleFavorite(item._id) },
  { label: "Archive", icon: Archive, onClick: () => archive(item._id) },
]} />
```

**Astryx components:** `ContextMenu` with `items` array, all icons from `lucide-react`

### 1.5 — Hover Actions on Sidebar Items

On hover, show a `+` button to add a sub-page and a `⋯` button for the context menu (in addition to right-click).

**Astryx components:** `HoverCard` or `Overlay(showOn: "hover")` for the actions overlay

---

## Phase 2 — Editor Overhaul (Days 3-5)

### 2.1 — Floating Format Bar Instead of Static Toolbar

The current toolbar is a static horizontal bar below the title. Notion uses a floating format bar that appears on text selection with relevant controls (bold/italic/underline for inline, heading/bullet/quote for block-level).

**What:** Keep the `BubbleMenu` (already integrated) but expand it with contextual controls based on what's selected:
- **Inline selection:** Bold, italic, underline, strikethrough, inline code, link
- **Empty block focused:** Heading 1-3, bullet list, ordered list, todo, quote, code block, divider, callout

```tsx
<BubbleMenu editor={editor} shouldShow={({ editorFrom }) => {
  // Only show on text selection
  return !editorFrom.state.selection.empty;
}}>
  <Toolbar size="sm">
    <ToggleButton label="Bold" isPressed={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
    <ToggleButton label="Italic" isPressed={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
    {/* Show Link button when text is selected */}
    <Button label="Link" variant="ghost" onClick={() => setShowLinkInput(true)} />
  </Toolbar>
</BubbleMenu>

<FloatingMenu editor={editor} shouldShow={({ editorFrom }) => {
  // Only show on empty block
  const { $head } = editorFrom.state.selection;
  return $head.parent.content.size === 0;
}}>
  {/* + button to insert blocks inline */}
  <IconButton variant="ghost" icon={<Plus size={20} />} label="Add block" />
</FloatingMenu>
```

**Astryx components:** `Toolbar`, `ToggleButton`, `ToggleButtonGroup`, `Button`, `IconButton`

**Tiptap extensions:** `@tiptap/extension-floating-menu` (already installed), `@tiptap/extension-link`

### 2.2 — Block Drag Handle (Grip)

Create a custom Tiptap extension that renders a grip icon on each block's left edge on hover:

```
┌── editor content area ──┐
│ ⋮⋮ This is a paragraph  │
│ ⋮⋮ ## This is a heading │
│ ⋮⋮ • List item          │
└──────────────────────────┘
```

**Implementation:**
1. Create a `GripExtension` that adds a `grip` node attribute
2. Use ProseMirror's `decorations` to render the grip element
3. On grip click, open a `Popover` with block actions
4. On grip drag, reorder blocks using `dnd-kit` or native HTML5 DnD

**External dep:** `@dnd-kit/core` + `@dnd-kit/sortable` for drag-and-drop

### 2.3 — `/` Command Menu → `CommandPalette`

Replace the custom slash menu popover with `CommandPalette`. The palette should:
1. Trigger from `/` keypress (already implemented)
2. Show categorized block types: Basic (text, heading 1-3), Lists (bullet, numbered, todo), Media (image, video), Advanced (code, quote, divider)
3. Support keyboard navigation (arrow keys + Enter)
4. Support live search filtering
5. Show keyboard shortcuts (`Kbd` component)
6. Dismiss on Escape (already implemented) or click outside

**Astryx components:** `CommandPalette` with `searchSource` and `CommandPaletteFooter` showing Kbd hints

### 2.4 — Toggle / Callout / Column Block Types

Add these missing block types that make Notion's editor distinctive:

**Toggle block:** `@tiptap/extension-collapsible` (or custom) — a collapsible section
**Callout:** Custom node — an info/quote block with an icon and colored background
**Columns:** `@tiptap/extension-column` — side-by-side content

These need:
1. New Tiptap extensions
2. Handlers in `nodeToBlock` / `blockToNode` for persistence
3. Entries in the slash command menu

### 2.5 — Markdown Shortcuts

Currently the `StarterKit` extension handles basic markdown shortcuts (`#`, `*`, `-`, `>`). Add:
- `- [ ]` → task list (already works with TaskList)
- `==text==` → highlight
- `^text^` → superscript
- `~text~` → subscript
- `$$` → inline math (requires KaTeX extension)

### 2.6 — Inline Mentions (@ pages, @ people)

Add `@tiptap/extension-mention` with two suggestion lists:
- `@` → search pages (from Convex query)
- `@@` → mention collaborators

---

## Phase 3 — Database Views Overhaul (Days 5-7)

### 3.1 — Table View: Use Astryx `Table` Component

The current `TableView` is a fully custom implementation with flexbox rows and inline inputs. Replace it with Astryx's `Table` component which provides:
- Column resizing via `useTableColumnResize`
- Column sorting via `useTableSortable`
- Column filtering via `PowerSearch` / `useTableFiltering`
- Column visibility via `useTableColumnSettings`
- Row selection via `useTableSelection`
- Pagination via `useTablePagination`

```tsx
import { Table, TableHeaderRow, TableRow, TableCell, useTableColumnResize, useTableSortable } from "@astryxdesign/core/Table";

function DatabaseView() {
  const { columns } = useTableColumnResize({ columns: tableColumns });
  const { sortedRows, sortColumn, sortDirection } = useTableSortable({ rows: tableRows, columns });
  
  return (
    <Table columns={columns} rows={sortedRows}>
      <TableHeaderRow />
      <TableRow>
        {(cell) => <TableCell>{cell}</TableCell>}
      </TableRow>
    </Table>
  );
}
```

**Astryx components:** `Table`, `TableHeaderRow`, `TableRow`, `TableCell`, + hooks (`useTableColumnResize`, `useTableSortable`, `useTableFiltering`, `useTablePagination`, `useTableSelection`, `useTableColumnSettings`)

**Note:** The `Table` component may have different API than described — check with `npx astryx component Table` for the exact props and hooks.

### 3.2 — View Switcher: SegmentedControl

Add a `SegmentedControl` above the database view to switch between Table / Board (Kanban) / Gallery:

```tsx
<SegmentedControl
  value={currentView}
  onChange={setCurrentView}
  items={[
    { value: "table", label: "Table", icon: Table },
    { value: "kanban", label: "Board", icon: Kanban },
    { value: "gallery", label: "Gallery", icon: Image },
  ]}
/>
```

**Astryx component:** `SegmentedControl`

### 3.3 — Database Property Types

The current column type system (text, number, select, checkbox) needs to match Notion's property types:
- Text → `TextInput`
- Number → `NumberInput`
- Select → `Selector`
- Multi-select → `Tokenizer`
- Date → `DateInput`
- Person → `Typeahead` (searchable user list)
- Checkbox → `CheckboxInput`
- URL → `TextInput(type="url")`
- Email → `TextInput(type="email")`
- Phone → `TextInput(type="tel")`
- Formula → read-only computed field

### 3.4 — Filter & Sort Bar

Add a filtering toolbar above the database using `PowerSearch`:

```tsx
<PowerSearch
  fields={[
    { label: "Status", options: ["Todo", "In Progress", "Done"] },
    { label: "Assignee", type: "user" },
    { label: "Date", type: "date" },
  ]}
  onChange={(filters) => applyFilters(filters)}
/>
```

**Astryx components:** `PowerSearch` for structured filtering, `Selector` for simple column-type filters

---

## Phase 4 — Global UX Polish (Days 7-9)

### 4.1 — User Menu

The current top nav shows the user's initial + name statically. Replace with a `DropdownMenu`:

```tsx
<DropdownMenu
  button={{
    label: user.name,
    icon: () => <Avatar name={user.name} size="sm" />,
    variant: "ghost",
  }}
  items={[
    { label: "Settings", icon: Settings },
    { label: "Appearance", icon: Moon },
    { type: "divider" },
    { label: "Sign out", icon: LogOut, onClick: signOut },
  ]}
/>
```

**Astryx components:** `DropdownMenu`, `Avatar`

### 4.2 — Keyboard Shortcuts

Add a `useEffect` in `WorkspacePage.tsx` to listen for global shortcuts:
- `Cmd/Ctrl + K` → open `CommandPalette`
- `Cmd/Ctrl + N` → create new page
- `Cmd/Ctrl + Shift + L` → toggle dark mode
- `Arrow Up/Down` → navigate sidebar

```tsx
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      setShowCommandPalette(true);
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "n") {
      e.preventDefault();
      handleCreateDoc();
    }
  };
  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, []);
```

### 4.3 — Breadcrumbs on Document Pages

Show the page hierarchy as breadcrumbs above the editor:

```tsx
<Breadcrumbs variant="supporting">
  <BreadcrumbItem label="Parent Page" href="/documents/parentId" />
  <BreadcrumbItem label="Current Page" isCurrent />
</Breadcrumbs>
```

**Astryx components:** `Breadcrumbs`, `BreadcrumbItem`

### 4.4 — Collaborator Presence in Sidebar + Top Nav

Show collaborator avatars in the top nav and sidebar using `AvatarGroup`+ `StatusDot`:

```tsx
<AvatarGroup size="sm" max={4}>
  {collaborators.map(c => (
    <Avatar key={c.userId} name={c.userName} src={c.avatarUrl} statusDot={<StatusDot variant="success" />} />
  ))}
</AvatarGroup>
```

**Astryx components:** `AvatarGroup`, `Avatar`, `StatusDot`, `HoverCard` (for "X also editing" on hover)

### 4.5 — Empty States with `EmptyState`

Replace custom empty/loading states with Astryx's `EmptyState`:

```tsx
<EmptyState
  icon={<FileText size={32} />}
  title="No pages yet"
  description="Create your first page to get started."
  primaryAction={{ label: "New Page", onClick: handleCreateDoc }}
/>
```

**Astryx component:** `EmptyState`

### 4.6 — Toast Notifications for Actions

Use `Toast` for non-blocking feedback on save, archive, duplicate, etc.:

```tsx
const { showToast } = useToast();
// After archiving:
showToast({ type: "info", title: "Page archived", duration: 2000 });
```

**Astryx component:** `Toast` + `useToast` hook

---

## Phase 5 — Performance & Polish (Day 10)

### 5.1 — Code Splitting with `React.lazy`

Lazy-load the three secondary views:

```tsx
const TableView = React.lazy(() => import("./TableView"));
const KanbanView = React.lazy(() => import("./KanbanView"));
const GalleryView = React.lazy(() => import("./GalleryView"));
```

### 5.2 — Vite manualChunks

Split TipTap and Convex into separate vendor chunks:

```ts
// vite.config.ts
build: {
  rollupOptions: {
    output: {
      manualChunks: {
        tiptap: ['@tiptap/react', '@tiptap/starter-kit', '@tiptap/pm'],
        convex: ['convex/react'],
      },
    },
  },
},
```

### 5.3 — Remove Unused Dependencies

```
npm uninstall @tiptap/extension-image @tiptap/extension-table @tiptap/extension-table-cell @tiptap/extension-table-header @tiptap/extension-table-row re-resizable
```

---

## Summary: Files to Change

| File | Phase | Change |
|------|-------|--------|
| `src/pages/WorkspacePage.tsx` | 1 | Replace SideNavItem recursion with TreeList. Add favorites, search, hover actions, context menu actions, keyboard shortcuts |
| `src/pages/EditorPage.tsx` | 2 | Replace slash menu with CommandPalette. Add block grip handles, floating toolbar, toggle/callout/column blocks, inline mentions, markdown shortcuts |
| `src/pages/TableView.tsx` | 3 | Replace custom table with Astryx Table + hooks. Add PowerSearch filtering, view switcher, proper property types |
| `src/pages/EditorPage.tsx` (header) | 0, 4 | Add emoji picker, breadcrumbs, collaborator avatars in top bar |
| `src/pages/KanbanView.tsx` | 1 | Add persistence via Convex (existing gaps). Add Astryx components for cards |
| `src/pages/GalleryView.tsx` | 1 | Add persistence via Convex (existing gaps) |
| `convex/schema.ts` | 1 | Add `isFavorite` field to documents |
| `convex/documents.ts` | 1 | Add `toggleFavorite` mutation |
| `src/App.tsx` | 5 | Add React.lazy for lazy-loaded views |
| `vite.config.ts` | 5 | Add manualChunks for code splitting |
| `src/index.css` | 2 | Add styles for block grip, callout, toggle blocks |
| `package.json` | 2, 5 | Add @dnd-kit/core, @tiptap/extension-link, @tiptap/extension-mention. Remove unused deps |

## Total Effort Estimate

| Phase | Human Time | AI Time | Tasks |
|-------|------------|---------|-------|
| Phase 0 — Quick Wins | 2 days | ~30 min | Emoji picker, command palette, grip handles, TreeList sidebar |
| Phase 1 — Sidebar Overhaul | 3 days | ~45 min | TreeList, favorites, search, context menu, hover actions |
| Phase 2 — Editor Overhaul | 5 days | ~1.5 hr | Floating toolbar, block grips, slash palette, toggle/callout/columns, mentions |
| Phase 3 — Database Views | 4 days | ~1 hr | Astryx Table integration, view switcher, property types, PowerSearch filters |
| Phase 4 — Global Polish | 3 days | ~45 min | User menu, keyboard shortcuts, breadcrumbs, presence, toasts, empty states |
| Phase 5 — Performance | 1 day | ~15 min | Code splitting, manualChunks, cleanup |
| **Total** | **~18 days** | **~4.5 hours** | |

Ready to begin. Say "start" and I'll execute Phase 0.
