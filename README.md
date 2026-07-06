# Astryx Notes

A modern, real-time Notion clone built with React, Astryx Design System, Convex, and Tiptap.

## Features

- **📝 Block-based Editor** — Rich text with headings, lists, tasks, blockquotes, code blocks, and more
- **📊 Database Views** — Inline tables, kanban boards, and gallery views
- **🔐 Custom Auth** — Secure sign-up and login with password hashing
- **📂 Nested Pages** — Collapsible, hierarchical document tree with drag support
- **👥 Real-time Collaboration** — Live presence indicators and instant sync via Convex
- **🎨 Astryx UI** — 150+ accessible components from Meta's design system
- **🌙 Dark Mode Ready** — Theme system supports light/dark with CSS custom properties

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19 + TypeScript + Vite |
| **UI Library** | [Astryx](https://github.com/facebook/astryx) by Meta (150+ components) |
| **Editor** | Tiptap (ProseMirror-based block editor) |
| **Backend** | Convex (real-time database + serverless functions) |
| **Auth** | Custom (SHA-256 hashed passwords, localStorage sessions) |
| **Icons** | Lucide React |
| **Routing** | React Router v6 |

## Getting Started

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
# Clone the repo
cd astryx

# Install dependencies
npm install

# Set up Convex (for real-time backend)
npx convex dev

# Copy environment variables
cp .env.example .env.local
# Edit .env.local with your Convex URL

# Start the dev server
npm run dev
```

### Convex Setup

The app uses Convex for all backend operations. To set it up:

1. Run `npx convex dev` — this starts a local Convex backend and generates type stubs
2. The Convex functions live in `convex/` and auto-deploy on save
3. Schema is defined in `convex/schema.ts`

## Project Structure

```
astryx/
├── convex/                  # Convex backend functions
│   ├── schema.ts            # Database schema
│   ├── auth.ts              # Auth mutations/queries
│   ├── documents.ts         # Document CRUD + blocks + tables
│   ├── auth.config.ts       # Auth configuration
│   └── _generated/          # Auto-generated Convex types
├── src/
│   ├── main.tsx             # Entry point with providers
│   ├── App.tsx              # Routing
│   ├── index.css            # Global styles + editor styles
│   ├── lib/
│   │   └── auth.tsx         # Auth context + provider
│   └── pages/
│       ├── LoginPage.tsx    # Sign-in with branded layout
│       ├── SignUpPage.tsx   # Sign-up with feature showcase
│       ├── WorkspacePage.tsx # App shell + sidebar + nav
│       ├── DocumentPage.tsx # Document router
│       ├── EditorPage.tsx   # Block editor (Tiptap)
│       ├── TableView.tsx    # Spreadsheet-style table
│       ├── KanbanView.tsx   # Kanban board
│       └── GalleryView.tsx  # Card gallery
├── .env.example
└── package.json
```

## Architecture

### Data Model

- **Users** — email, name, password hash
- **Documents** — title, parent (for nesting), content type, icon, archived state
- **Blocks** — individual editor blocks within a document (text, heading, list, etc.)
- **Table Data** — columns + rows for table views
- **Collaborator Sessions** — real-time presence tracking

### Views

Documents have a `contentType` field that determines how they're rendered:
- `editor` (default) — Full Tiptap block editor
- `table` — Editable spreadsheet with columns
- `kanban` — Drag-and-drop kanban board
- `gallery` — Visual card gallery

## License

MIT
