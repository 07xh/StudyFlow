import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { activateDialog, trapDialogTab } from "./modalInteraction";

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
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFocusIdx(0);
    return activateDialog(()=>inputRef.current,()=>dialogRef.current);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.filter((i) => i.category !== "批量操作").slice(0, 8);
    return items.filter((i) => [i.title,i.description,i.category].join(" ").toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => { setFocusIdx(i=>Math.min(i,Math.max(0,filtered.length-1))); },[filtered.length]);

  useEffect(() => {
    if (open) dialogRef.current?.querySelector('[data-command-active="true"]')?.scrollIntoView({block:"nearest"});
  }, [open, focusIdx]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === "Tab") { trapDialogTab(e,dialogRef.current); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); inputRef.current?.focus(); setFocusIdx((i) => (i + 1) % Math.max(1, filtered.length)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); inputRef.current?.focus(); setFocusIdx((i) => (i - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length)); }
    else if (e.key === "Enter" && e.target === inputRef.current && filtered[focusIdx]) {
      e.preventDefault();
      onClose();
      filtered[focusIdx].onRun();
    }
  };

  return (
    <div className="sf-command-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={handleKeyDown}>
      <div ref={dialogRef} tabIndex={-1} className="sf-command-dialog" role="dialog"
        aria-modal="true" aria-label="快捷指令面板">
        <div className="sf-command-search">
          <div className="sf-command-search-field">
            <Search size={15} aria-hidden="true"/>
            <input ref={inputRef} role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-label="搜索快捷指令" aria-controls={listId}
              aria-activedescendant={filtered[focusIdx] ? listId+"-option-"+focusIdx : undefined}
              aria-expanded="true" value={query}
              onChange={(e) => { setQuery(e.target.value); setFocusIdx(0); }}
              placeholder="搜索课程、功能或批量操作…"/>
          </div>
          <button type="button" onClick={onClose} className="sf-command-escape" aria-label="关闭快捷指令面板">Esc</button>
        </div>
        <div id={listId} className="sf-command-results" role="listbox" aria-label="快捷指令结果">
          {filtered.length === 0 ? (
            <div className="sf-command-empty" role="status">没有匹配「{query}」的结果</div>
          ) : (
            filtered.map((item, idx) => (
              <button key={item.id} id={listId+"-option-"+idx} type="button" role="option"
                aria-selected={idx === focusIdx} data-command-active={idx === focusIdx}
                className={"sf-command-option"+(idx===focusIdx?" is-active":"")}
                onMouseEnter={() => setFocusIdx(idx)} onFocus={() => setFocusIdx(idx)}
                onClick={() => { onClose(); item.onRun(); }}>
                <span className="sf-command-option-copy">
                  <strong>{item.title}</strong>
                  <small>{item.description}</small>
                </span>
                <span className="sf-command-category">{item.category}</span>
              </button>
            ))
          )}
        </div>
        <div className="sf-command-footer">
          <span>↑↓ 选择 · Enter 执行 · Esc 关闭</span>
          <span>快捷键：1–8 切页 · [ 收缩栏</span>
        </div>
      </div>
    </div>
  );
};
