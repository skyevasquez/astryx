import React from "react";
import { useState, useEffect, useCallback } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "../lib/auth";
import { Text } from "@astryxdesign/core/Text";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Button } from "@astryxdesign/core/Button";
import { Popover } from "@astryxdesign/core/Popover";
import { Plus, Trash2, Type, Hash, Calendar, CheckSquare, List as ListIcon } from "lucide-react";
import type { Doc } from "../../convex/_generated/dataModel";

interface TableViewProps {
  document: Doc<"documents">;
}

interface Column {
  id: string;
  name: string;
  type: string;
  options?: string[];
}

interface Row {
  id: string;
  cells: Record<string, any>;
  order: number;
}

export default function TableView({ document }: TableViewProps) {
  const { user } = useAuth();
  const [columns, setColumns] = useState<Column[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasInitialized = useRef(false);

  const getTableData = useQuery(api.documents.getTableData, {
    documentId: document._id as Id<"documents">,
  });

  const saveTableData = useMutation(api.documents.saveTableData);
  const updateDocument = useMutation(api.documents.updateDocument);
  const trackPresence = useMutation(api.documents.trackPresence);

  // Track presence
  useEffect(() => {
    if (!user) return;
    trackPresence({
      documentId: document._id as Id<"documents">,
      userId: user._id as Id<"users">,
      userName: user.name,
    });
    return () => {
      // Presence cleanup handled server-side via 5-minute expiry window
    };
  }, [user, document._id, trackPresence]);

  // Sync table data from server — always applies updates for real-time collaboration
  useEffect(() => {
    if (!getTableData) return;
    if (!hasInitialized.current) {
      hasInitialized.current = true;
    }
    setColumns(getTableData.columns || []);
    setRows(getTableData.rows || []);
  }, [getTableData]);

  // Auto-save
  const save = useCallback(
    (newCols: Column[], newRows: Row[]) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        await saveTableData({
          documentId: document._id as Id<"documents">,
          columns: newCols,
          rows: newRows,
        });
        await updateDocument({
          documentId: document._id as Id<"documents">,
          title: document.title,
        });
      }, 500);
    },
    [document._id, saveTableData, updateDocument, document.title]
  );

  const addRow = useCallback(() => {
    const newRow: Row = {
      id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      cells: {},
      order: rows.length,
    };
    const newRows = [...rows, newRow];
    setRows(newRows);
    save(columns, newRows);
  }, [rows, columns, save]);

  const deleteRow = useCallback(
    (rowId: string) => {
      const newRows = rows.filter((r) => r.id !== rowId);
      setRows(newRows);
      save(columns, newRows);
    },
    [rows, columns, save]
  );

  const updateCell = useCallback(
    (rowId: string, colId: string, value: any) => {
      const newRows = rows.map((r) => {
        if (r.id !== rowId) return r;
        return { ...r, cells: { ...r.cells, [colId]: value } };
      });
      setRows(newRows);
      save(columns, newRows);
    },
    [rows, columns, save]
  );

  const addColumn = useCallback(
    (type: string = "text") => {
      const newCol: Column = {
        id: `col_${Date.now()}`,
        name: `Column ${columns.length + 1}`,
        type,
      };
      if (type === "select") {
        newCol.options = ["Option 1", "Option 2"];
      }
      const newCols = [...columns, newCol];
      const newRows = rows.map((r) => ({
        ...r,
        cells: { ...r.cells, [newCol.id]: null },
      }));
      setColumns(newCols);
      setRows(newRows);
      save(newCols, newRows);
    },
    [columns, rows, save]
  );

  const deleteColumn = useCallback(
    (colId: string) => {
      const newCols = columns.filter((c) => c.id !== colId);
      const newRows = rows.map((r) => {
        const { [colId]: _, ...rest } = r.cells;
        return { ...r, cells: rest };
      });
      setColumns(newCols);
      setRows(newRows);
      save(newCols, newRows);
    },
    [columns, rows, save]
  );

  const updateColumnName = useCallback(
    (colId: string, name: string) => {
      const newCols = columns.map((c) => (c.id === colId ? { ...c, name } : c));
      setColumns(newCols);
      save(newCols, rows);
    },
    [columns, rows, save]
  );

  const renderCell = (row: Row, col: Column) => {
    const value = row.cells[col.id] ?? "";

    switch (col.type) {
      case "checkbox":
        return (
          <input
            type="checkbox"
            checked={!!value}
            onChange={(e) => updateCell(row.id, col.id, e.target.checked)}
            style={{ cursor: "pointer", width: 16, height: 16 }}
          />
        );
      case "select":
        return (
          <select
            value={value as string}
            onChange={(e) => updateCell(row.id, col.id, e.target.value)}
            style={{
              border: "none",
              outline: "none",
              background: "transparent",
              width: "100%",
              padding: "4px 8px",
              fontSize: 14,
              color: "var(--color-text-primary)",
              cursor: "pointer",
            }}
          >
            <option value="">—</option>
            {(col.options || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );
      case "number":
        return (
          <input
            type="number"
            value={value as string}
            onChange={(e) => updateCell(row.id, col.id, e.target.value === "" ? "" : Number(e.target.value))}
            placeholder="..."
            style={{
              border: "none",
              outline: "none",
              background: "transparent",
              width: "100%",
              padding: "4px 8px",
              fontSize: 14,
              color: "var(--color-text-primary)",
            }}
          />
        );
      default:
        return (
          <input
            type="text"
            value={value as string}
            onChange={(e) => updateCell(row.id, col.id, e.target.value)}
            placeholder="..."
            style={{
              border: "none",
              outline: "none",
              background: "transparent",
              width: "100%",
              padding: "4px 8px",
              fontSize: 14,
              color: "var(--color-text-primary)",
            }}
          />
        );
    }
  };

  const columnTypeIcon = (type: string) => {
    switch (type) {
      case "number": return Hash;
      case "date": return Calendar;
      case "checkbox": return CheckSquare;
      case "select": return ListIcon;
      default: return Type;
    }
  };

  return (
    <div className="scroll-x-mobile" style={{ height: "100%", overflow: "auto", background: "var(--color-background-body)" }}>
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 24px",
          borderBottom: "1px solid var(--color-border)",
          background: "var(--color-background-surface)",
        }}
      >
        <Text type="body" weight="semibold">
          {document.title}
        </Text>
        <Button variant="secondary" label="Add Row" icon={Plus} onClick={addRow} />
      </div>

      {/* Table */}
      <div style={{ padding: "16px 24px", overflow: "auto" }}>
        <div style={{ minWidth: columns.length * 150 || 400 }}>
          {/* Header row */}
          <div style={{ display: "flex", borderBottom: "2px solid var(--color-border)" }}>
            <div style={{ width: 40, flexShrink: 0 }} />
            {columns.map((col) => (
              <div
                key={col.id}
                style={{
                  flex: 1,
                  minWidth: 150,
                  padding: "8px 12px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  position: "relative",
                }}
              >
                {React.createElement(columnTypeIcon(col.type), { size: 14, style: { color: "var(--color-text-secondary)" } })}
                <input
                  value={col.name}
                  onChange={(e) => updateColumnName(col.id, e.target.value)}
                  style={{
                    border: "none",
                    outline: "none",
                    background: "transparent",
                    fontWeight: 600,
                    fontSize: 13,
                    color: "var(--color-text-primary)",
                    width: "100%",
                  }}
                />
                <IconButton
                  variant="ghost"
                  size="sm"
                  icon={<Trash2 size={16} />}
                  clickAction={() => deleteColumn(col.id)}
                />
              </div>
            ))}
            {/* Add column button */}
            <div style={{ width: 40, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Popover
                trigger={
                  <IconButton variant="ghost" size="sm" icon={<Plus size={16} />} />
                }
              >
                <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    label="Text"
                    icon={Type}
                    onClick={() => addColumn("text")}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    label="Number"
                    icon={Hash}
                    onClick={() => addColumn("number")}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    label="Select"
                    icon={ListIcon}
                    onClick={() => addColumn("select")}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    label="Checkbox"
                    icon={CheckSquare}
                    onClick={() => addColumn("checkbox")}
                  />
                </div>
              </Popover>
            </div>
          </div>

          {/* Data rows */}
          {rows.length === 0 ? (
            <div
              style={{
                padding: "32px 16px",
                textAlign: "center",
                color: "var(--color-text-secondary)",
                borderBottom: "1px solid var(--color-border)",
              }}
            >
              <Text type="body" color="secondary">
                No rows yet. Click "Add Row" to get started.
              </Text>
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                style={{
                  display: "flex",
                  borderBottom: "1px solid var(--color-border)",
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    width: 40,
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <IconButton
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 size={16} />}
                    clickAction={() => deleteRow(row.id)}
                  />
                </div>
                {columns.map((col) => (
                  <div
                    key={col.id}
                    style={{
                      flex: 1,
                      minWidth: 150,
                      borderRight: "1px solid var(--color-border)",
                    }}
                  >
                    {renderCell(row, col)}
                  </div>
                ))}
                <div style={{ width: 40, flexShrink: 0 }} />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

