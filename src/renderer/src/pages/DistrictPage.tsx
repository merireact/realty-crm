import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowUpDown, Building2, CalendarDays, HardHat, Search } from "lucide-react";
import { areaRange, ppm, stageText, streetAddress, unwrap } from "../lib/format";
import { Select, TextInput } from "../components/ui";

export function DistrictPage() {
  const { id } = useParams();
  const [rows, setRows] = useState<ComplexCard[]>([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("name");
  const [developer, setDeveloper] = useState("");
  const [stage, setStage] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    unwrap(window.realty.complexes()).then(setRows).catch(() => setRows([]));
  }, [id]);
  const district = rows.find((row) => row.districtId === id);
  const developers = [...new Set(rows.filter((row) => row.districtId === id).map((row) => row.developerName))];
  const list = useMemo(() => {
    const filtered = rows.filter((row) => row.districtId === id).filter((row) => {
      const hay = `${row.name} ${row.developerName} ${row.address}`.toLowerCase();
      if (query && !hay.includes(query.toLowerCase())) return false;
      if (developer && row.developerName !== developer) return false;
      if (stage && row.constructionStage !== stage) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (sort === "price") return (a.pricePerM2Min ?? 1e15) - (b.pricePerM2Min ?? 1e15);
      if (sort === "delivery") return (a.deliveryYearFrom ?? 9999) - (b.deliveryYearFrom ?? 9999);
      if (sort === "available") return b.availableCount - a.availableCount;
      return a.name.localeCompare(b.name, "ru");
    });
  }, [rows, id, query, sort, developer, stage]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">{district?.districtName ?? "Район"}</h1>
        <p className="mt-1 text-muted">{list.length} жилых комплексов</p>
      </header>
      <div className="grid grid-cols-4 items-end gap-3">
        <FilterSelect icon={<Search size={14} />} label="Поиск">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted" />
            <TextInput className="!pl-10" placeholder="По названию, застройщику, адресу" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </FilterSelect>
        <FilterSelect icon={<ArrowUpDown size={14} />} label="Сортировка">
          <Select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name">По названию</option>
            <option value="price">По стоимости м²</option>
            <option value="delivery">По сроку сдачи</option>
            <option value="available">По числу свободных квартир</option>
          </Select>
        </FilterSelect>
        <FilterSelect icon={<Building2 size={14} />} label="Застройщик">
          <Select value={developer} onChange={(e) => setDeveloper(e.target.value)}>
            <option value="">Все застройщики</option>
            {developers.map((name) => <option key={name}>{name}</option>)}
          </Select>
        </FilterSelect>
        <FilterSelect icon={<HardHat size={14} />} label="Стадия">
          <Select value={stage} onChange={(e) => setStage(e.target.value)}>
            <option value="">Любая стадия</option>
            {Object.entries(stageText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </FilterSelect>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {list.map((item) => (
          <button key={item.id} className="overflow-hidden rounded-3xl border border-line bg-card text-left shadow-card" onClick={() => navigate(`/complexes/${item.id}`)}>
            <div className="aspect-[4/3] bg-soft">
              {item.primaryPhotoId ? <img src={`media://photo/${item.primaryPhotoId}`} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-muted">Фото ещё нет</div>}
            </div>
            <div className="space-y-1 p-4">
              <div className="text-lg font-bold">{item.name}</div>
              <div className="text-sm text-muted">{item.districtName}</div>
              <div className="text-sm">{streetAddress(item.address, item.districtName) || "Адрес не указан"}</div>
              <div className="text-sm text-muted">{item.developerName}</div>
              <div className="pt-2 text-sm">{ppm(item.pricePerM2Min, item.pricePerM2Max, item.priceCurrency)} / м²</div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-sm text-muted">
                <span className="inline-flex items-center gap-1"><CalendarDays size={13} /> {item.deliveryLabel || "не указана"}</span>
                <span className="inline-flex items-center gap-1"><HardHat size={13} /> {stageText[item.constructionStage] || "Не указана"}</span>
              </div>
              <div className="text-sm text-muted">Площади: {areaRange(item.areaMin, item.areaMax)}</div>
              <div className="text-xs text-muted">Свободных квартир в базе: {item.availableCount}. {item.dataStatus === "incomplete" ? "Цены в презентации не были указаны." : ""}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function FilterSelect({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <span className="text-accent-strong/70">{icon}</span>
        {label}
      </div>
      {children}
    </div>
  );
}
