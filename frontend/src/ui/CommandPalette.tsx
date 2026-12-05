import {useEffect, useMemo, useRef, useState, type FC, type KeyboardEvent} from "react";
import {Search} from "lucide-react";
import {activateDialog, trapDialogTab} from "./modalInteraction";

export interface CommandPaletteItem {
  id: string;
  category: "页面导航" | "课程直达" | "快捷操作";
  title: string;
  description: string;
  onRun: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  items: CommandPaletteItem[];
  onClose: () => void;
}

/** Ctrl+K Spotlight Command Palette with IME composition guard and modalInteraction focus trap. */
export const CommandPalette: FC<CommandPaletteProps> = ({open, items, onClose}) => {
  const [query, setQuery] = useState("");
  const [focusIdx, setFocusIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFocusIdx(0);
    if (typeof document === "undefined") return;
    return activateDialog(() => inputRef.current, () => panelRef.current);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.filter((item) => item.category !== "快捷操作").slice(0, 8);
    return items.filter((item) => `${item.title} ${item.description} ${item.category}`.toLowerCase().includes(q));
  }, [items, query]);

  const activeIdx = Math.min(focusIdx, Math.max(0, filtered.length - 1));

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === "Tab") { trapDialogTab(e, panelRef.current); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setFocusIdx((i) => (i + 1) % Math.max(1, filtered.length)); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); setFocusIdx((i) => (i - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length)); return; }
    if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229 && filtered[activeIdx]) {
      e.preventDefault();
      const target = filtered[activeIdx];
      onClose();
      target.onRun();
    }
  };

  return (
    <div
      className="sf-v2-cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="快捷指令面板"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={onKeyDown}
    >
      <div ref={panelRef} tabIndex={-1} className="sf-v2-cmd-dialog">
        <div style={{display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid var(--line)"}}>
          <Search size={16} style={{color: "var(--muted)", flexShrink: 0}} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setFocusIdx(0); }}
            placeholder="搜索页面、课程或输入指令…"
            aria-label="搜索页面或课程"
            style={{flex: 1, background: "transparent", border: 0, outline: "none", fontSize: 14, color: "var(--text)"}}
          />
          <button type="button" className="sf-v2-icon-btn" onClick={onClose} style={{width: "auto", padding: "0 8px", fontSize: 12}}>Esc</button>
        </div>
        <div style={{maxHeight: 340, overflowY: "auto", padding: 8}}>
          {filtered.length === 0 ? (
            <div style={{padding: "28px 16px", textAlign: "center", fontSize: 13, color: "var(--muted)"}}>没有匹配「{query}」的页面或课程</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`sf-v2-cmd-item${idx === activeIdx ? " is-focused" : ""}`}
                onClick={() => { onClose(); item.onRun(); }}
              >
                <div style={{minWidth: 0}}>
                  <div style={{fontSize: 14, fontWeight: 500}}>{item.title}</div>
                  <div style={{fontSize: 12, color: "var(--muted)"}}>{item.description}</div>
                </div>
                <span style={{fontSize: 12, color: "var(--muted)", flexShrink: 0}}>{item.category}</span>
              </button>
            ))
          )}
        </div>
        <div className="sf-v2-cmd-footer">
          <span>↑↓ 选择 · Enter 执行 · Esc 关闭</span>
          <span>快捷键：1–9 切页 · [ 收缩栏</span>
        </div>
      </div>
    </div>
  );
};
