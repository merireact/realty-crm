import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { Calculator, GraduationCap, Home, MapPin, Pencil, Plus, Settings, SlidersHorizontal } from "lucide-react";
import mark from "../assets/mark.png";
import { unwrap } from "../lib/format";
import { Button, Field, Modal, TextInput } from "./ui";

export function Shell() {
  const [districts, setDistricts] = useState<DistrictRow[]>([]);
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("Ереван");
  const [error, setError] = useState("");
  const location = useLocation();

  const load = () => {
    unwrap(window.realty.districts()).then(setDistricts).catch(() => setDistricts([]));
  };
  useEffect(load, [location.pathname]);

  return (
    <div className="flex min-h-full">
      <aside className="fixed inset-y-0 flex w-[248px] flex-col border-r border-line bg-sidebar px-3 py-4">
        <div className="mb-3 flex items-center gap-2 px-2">
          <img src={mark} alt="" className="h-9 w-9 rounded-2xl object-cover" />
          <div>
            <div className="text-sm font-semibold tracking-wide">REALTY CRM</div>
            <div className="text-xs text-muted">Новостройки Еревана</div>
          </div>
        </div>
        <nav className="space-y-1">
          <Item to="/" icon={<Home size={16} />} label="Главная" end />
          <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-soft" onClick={() => setOpen((v) => !v)}>
            <MapPin size={16} /> Районы
          </button>
          {open && (
            <div className="space-y-0.5 pl-2">
              {districts.filter((district) => district.complexes > 0).map((district) => (
                <NavLink key={district.id} to={`/districts/${district.id}`} className={({ isActive }) => `flex items-center justify-between rounded-xl px-3 py-1 text-sm ${isActive ? "bg-soft text-accent-strong" : "text-muted hover:bg-card"}`}>
                  <span className="truncate">{district.name}</span>
                  <span className="text-xs">{district.complexes}</span>
                </NavLink>
              ))}
              <button className="flex items-center gap-1 px-3 py-1.5 text-xs text-accent-strong" onClick={() => setAdding(true)}>
                <Plus size={12} /> Район
              </button>
            </div>
          )}
          <Item to="/calculator" icon={<Calculator size={16} />} label="Калькулятор рассрочки" />
          <Item to="/match" icon={<SlidersHorizontal size={16} />} label="Подбор для клиента" />
          <Item to="/training" icon={<GraduationCap size={16} />} label="Обучалка" />
          <Item to="/editor" icon={<Pencil size={16} />} label="Редактор ЖК" />
          <Item to="/settings" icon={<Settings size={16} />} label="Настройки" />
        </nav>
        <div className="mt-auto px-3 pt-4 text-xs text-muted">Данные хранятся на этом компьютере</div>
      </aside>
      <main className="ml-[248px] min-h-screen flex-1 px-8 py-7">
        <Outlet context={{ reloadDistricts: load }} />
      </main>
      {adding && (
        <Modal title="Новый район" onClose={() => setAdding(false)}>
          <div className="space-y-3">
            <Field label="Название"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Город"><TextInput value={city} onChange={(e) => setCity(e.target.value)} /></Field>
            {error && <div className="text-sm text-danger">{error}</div>}
            <Button onClick={async () => {
              try {
                await unwrap(window.realty.createDistrict(name, city));
                setName("");
                setAdding(false);
                load();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Ошибка");
              }
            }}>Добавить</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Item({ to, icon, label, end }: { to: string; icon: ReactNode; label: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${isActive ? "bg-soft text-accent-strong" : "hover:bg-card"}`}>
      {icon} {label}
    </NavLink>
  );
}
