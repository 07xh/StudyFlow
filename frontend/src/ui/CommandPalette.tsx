import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

export interface CommandEntry {
  id: string;
  category: "课程直达" | "功能页面" | "批量操作" | "界面偏好";
  title: string;
  description: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  items: CommandEntry[];
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, items, onClose }) => {
  const [query, setQuery] = useState("");
  const [focusIdx, setFocusIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setFocusIdx(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      returnFocusRef.current?.focus();
      returnFocusRef.current = null;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.filter((i) => i.category !== "批量操作").slice(0, 8);
    return items.filter((i) => [i.title,i.description,i.category].join(" ").toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => {
    if (open) dialogRef.current?.querySelector('[data-command-active="true"]')?.scrollIntoView({block:"nearest"});
  }, [open, focusIdx]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === "Tab" && dialogRef.current) {
      const els = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("input, button"));
      if (els.length) {
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setFocusIdx((i) => (i + 1) % Math.max(1, filtered.length)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setFocusIdx((i) => (i - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length)); }
    else if (e.key === "Enter" && e.target === inputRef.current && filtered[focusIdx]) {
      e.preventDefault();
      onClose();
      filtered[focusIdx].onRun();
    }
  };

  return (
    <div className="sf-command-overlay" role="dialog" aria-modal="true" aria-label="快捷指令面板" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={handleKeyDown}>
      <div ref={dialogRef} className="sf-command-dialog" style={{ maxWidth: 560, overflow: "hidden", alignSelf: "flex-start", marginTop: "11vh" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid var(--sf-border)" }}>
          <Search size={16} style={{ color: "var(--sf-ink-3)" }} />
          <input ref={inputRef} aria-label="搜索快捷指令" value={query} onChange={(e) => { setQuery(e.target.value); setFocusIdx(0); }} placeholder="搜索课程、功能或界面偏好…" style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", fontSize: 14, color: "var(--sf-ink)" }} />
          <button type="button" onClick={onClose} className="sf-toolbar-icon" style={{ padding: "2px 8px", fontSize: 12 }}>Esc</button>
        </div>
        <div style={{ maxHeight: 340, overflowY: "auto", padding: 8 }}>
          {filtered.length === 0 ? (
            <div style={{ padding: "28px 16px", textAlign: "center", fontSize: 13, color: "var(--sf-ink-3)" }}>没有匹配「{query}」的结果</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                data-command-active={idx === focusIdx}
                onMouseEnter={() => setFocusIdx(idx)}
                onClick={() => { onClose(); item.onRun(); }}
                style={{
                  width: "100%", textAlign: "left", padding: "9px 12px", borderRadius: 11, border: "none", cursor: "pointer",
                  display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12,
                  background: idx === focusIdx ? "var(--sf-accent-soft)" : "transparent"
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: "var(--sf-ink)" }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: "var(--sf-ink-2)" }}>{item.description}</div>
                </div>
                <span style={{ fontSize: 12, color: "var(--sf-ink-3)", flexShrink: 0 }}>{item.category}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
