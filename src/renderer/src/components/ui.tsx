import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "soft" }) {
  const styles = {
    primary: "bg-accent text-white hover:bg-accent-strong",
    ghost: "bg-transparent hover:bg-soft",
    soft: "bg-soft text-accent-strong hover:opacity-80",
    danger: "bg-transparent text-danger hover:bg-soft",
  }[variant];
  return <button className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm transition disabled:opacity-50 ${styles} ${className}`} {...props} />;
}

export function Field({ label, icon, children, as = "label" }: { label: string; icon?: ReactNode; children: ReactNode; as?: "label" | "div" }) {
  const Tag = as;
  return (
    <Tag className="block space-y-1.5 text-sm">
      <span className="flex items-center gap-1.5 text-muted">
        {icon && <span className="inline-flex shrink-0 text-accent-strong/70">{icon}</span>}
        {label}
      </span>
      {children}
    </Tag>
  );
}

export function ToggleChips({
  options,
  value,
  onChange,
  allLabel = "Все",
}: {
  options: { value: string; label: string; hint?: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  allLabel?: string;
}) {
  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className={`rounded-xl px-3 py-1.5 text-sm ${value.length === 0 ? "bg-accent text-white" : "bg-soft"}`} onClick={() => onChange([])}>
        {allLabel}
      </button>
      {options.map((item) => {
        const on = value.includes(item.value);
        return (
          <button key={item.value} type="button" onClick={() => toggle(item.value)} className={`rounded-xl px-3 py-1.5 text-sm ${on ? "bg-accent text-white" : "bg-soft"}`}>
            {item.label}
            {item.hint && <span className={`ml-1.5 text-xs ${on ? "text-white/75" : "text-muted"}`}>{item.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function MultiPicker({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder = "Найти",
}: {
  options: { value: string; label: string; hint?: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder: string;
  searchPlaceholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [placement, setPlacement] = useState({ above: false, maxHeight: 360 });
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open || !rootRef.current) return;
    const place = () => {
      const field = rootRef.current?.getBoundingClientRect();
      if (!field) return;
      const spaceBelow = window.innerHeight - field.bottom - 16;
      const spaceAbove = field.top - 16;
      const above = spaceBelow < 240 && spaceAbove > spaceBelow;
      setPlacement({ above, maxHeight: Math.max(180, Math.floor(above ? spaceAbove : spaceBelow)) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  const selected = options.filter((item) => value.includes(item.value));
  const q = query.trim().toLowerCase();
  const visible = options.filter((item) => item.label.toLowerCase().includes(q));
  const shown = selected.slice(0, 3);
  const rest = selected.length - shown.length;

  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  };

  return (
    <div ref={rootRef} className="relative">
      <div
        role="combobox"
        aria-expanded={open}
        className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-xl border bg-card px-2 py-1.5 text-left text-sm ${open ? "border-accent" : "border-line"}`}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {selected.length === 0 && <span className="px-1 text-muted">{placeholder}</span>}
          {shown.map((item) => (
            <span key={item.value} className="inline-flex max-w-[11rem] items-center gap-1 rounded-lg bg-soft py-0.5 pl-2 pr-1 text-xs text-accent-strong">
              <span className="truncate">{item.label}</span>
              <button
                type="button"
                aria-label={`Убрать ${item.label}`}
                className="rounded p-0.5 hover:bg-card"
                onClick={(event) => {
                  event.stopPropagation();
                  toggle(item.value);
                }}
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {rest > 0 && <span className="px-1 text-xs text-muted">+{rest}</span>}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </div>
      {open && (
        <div
          className={`absolute left-0 z-40 flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card ${placement.above ? "bottom-full mb-1" : "top-full mt-1"}`}
          style={{ maxHeight: placement.maxHeight }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="shrink-0 border-b border-line p-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  const first = visible[0];
                  if (!first) return;
                  toggle(first.value);
                  setQuery("");
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg bg-soft py-2 pl-8 pr-3 text-sm outline-none"
              />
            </div>
          </div>
          {visible.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-muted">Ничего не найдено</div>
          ) : (
            <div className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-0.5 overflow-auto p-1.5">
              {visible.map((item, index) => {
                const on = value.includes(item.value);
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => toggle(item.value)}
                    className={`flex items-start gap-2 rounded-xl px-2 py-1.5 text-left text-sm ${on ? "bg-soft text-accent-strong" : "hover:bg-soft"} ${q && index === 0 ? "ring-1 ring-accent" : ""}`}
                  >
                    <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-accent bg-accent text-white" : "border-line bg-card"}`}>
                      {on && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 leading-5">{item.label}</span>
                    {item.hint && <span className="ml-auto shrink-0 text-xs text-muted">{item.hint}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {value.length > 0 && (
            <div className="shrink-0 border-t border-line px-2 py-1.5">
              <button type="button" className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-soft hover:text-ink" onClick={() => onChange([])}>
                Сбросить
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const control = "w-full rounded-xl border border-line bg-card py-2 outline-none focus:border-accent";

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${control} pl-3 pr-3 ${className}`} {...props} />;
}
export function Area({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${control} min-h-24 resize-y pl-3 pr-3 ${className}`} {...props} />;
}
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative w-full">
      <select className={`${control} appearance-none pl-3 pr-11 ${className}`} {...props} />
      <ChevronDown size={16} strokeWidth={2} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  );
}

export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-6" onMouseDown={onClose}>
      <div className={`max-h-[88vh] w-full ${wide ? "max-w-5xl" : "max-w-2xl"} overflow-auto rounded-3xl border border-line bg-card p-6 shadow-card`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" onClick={onClose}>Закрыть</Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{children}</div>;
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "ok"; children: ReactNode }) {
  return <div className={`rounded-2xl px-4 py-3 text-sm ${tone === "ok" ? "bg-soft text-ok" : "bg-soft text-warn"}`}>{children}</div>;
}
