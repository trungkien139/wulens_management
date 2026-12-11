"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, Search } from "lucide-react";
import { LensIris } from "./LensIris";
import type { LensModel } from "./Fields";

// "Xám", "xam" and "XAM" all match.
const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
const label = (model: LensModel) => `${model.name} · ${model.sku}`;

// A text box that suggests lens models while you type. `value` is the chosen model id, or "".
export function LensModelPicker({ title, models, value, onChange, name }: {
  title: string; models: LensModel[]; value: string; onChange: (modelId: string) => void; name?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = models.find(model => String(model.id) === value);
  const [text, setText] = useState(selected ? label(selected) : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    // With a model already chosen, show everything so another one can be picked.
    const words = selected && text === label(selected) ? [] : plain(text).split(/\s+/).filter(Boolean);
    const found = models.filter(model => {
      const haystack = plain(`${model.name} ${model.sku}`);
      return words.every(word => haystack.includes(word));
    });
    // Names that start with what was typed come first.
    const first = words[0];
    return first ? found.sort((a, b) => Number(plain(b.name).startsWith(first)) - Number(plain(a.name).startsWith(first))) : found;
  }, [models, text, selected]);

  // Blocks the form until a suggestion is actually chosen.
  useEffect(() => {
    input.current?.setCustomValidity(selected ? "" : "Chọn một mẫu trong danh sách gợi ý");
  }, [selected]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function choose(model: LensModel) {
    setText(label(model));
    setOpen(false);
    if (String(model.id) !== value) onChange(String(model.id));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      else setActive(index => Math.min(Math.max(index + (event.key === "ArrowDown" ? 1 : -1), 0), matches.length - 1));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (matches[active]) choose(matches[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="field relative">
      <label htmlFor={id}>{title}</label>
      <div className="relative">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/45" />
        <input ref={input} id={id} required value={text} placeholder="Gõ tên hoặc mã mẫu" autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${id}-${matches[active].id}` : undefined}
          style={{ paddingLeft: "2.25rem" }}
          onFocus={event => { setOpen(true); setActive(0); event.target.select(); }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          onChange={event => {
            setText(event.target.value);
            setOpen(true);
            setActive(0);
            if (value) onChange("");
          }} />
      </div>
      {name && <input type="hidden" name={name} value={value} />}
      {open && <ul ref={list} id={`${id}-list`} role="listbox" aria-label={title}
        className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-2xl border border-sage/50 bg-white p-1 shadow-lg">
        {matches.map((model, index) => {
          const total = model.variants.reduce((sum, variant) => sum + variant.quantity, 0);
          return <li key={model.id} id={`${id}-${model.id}`} role="option" aria-selected={String(model.id) === value}
            // Keeps focus in the text box so the list does not close before the click lands.
            onMouseDown={event => event.preventDefault()}
            onClick={() => choose(model)} onMouseMove={() => setActive(index)}
            className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${index === active ? "bg-mint" : ""}`}>
            <LensIris name={model.name} size={28} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{model.name}</span>
              <span className="block truncate text-xs font-normal text-ink/60">{model.sku}, kho {model.warehouse.code}</span>
            </span>
            {String(model.id) === value && <Check size={16} aria-hidden className="text-brand" />}
            <span className={`shrink-0 text-xs font-normal tabular-nums ${total ? "text-ink/60" : "text-danger"}`}>{total ? `${total} chiếc` : "Hết"}</span>
          </li>;
        })}
        {!matches.length && <li className="px-3 py-2 text-sm font-normal text-ink/65">Không có mẫu nào khớp “{text}”.</li>}
      </ul>}
    </div>
  );
}
