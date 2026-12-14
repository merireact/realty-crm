import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { MatchHit, MatchSort } from "@shared/match/match";
import { buildProposal, type ProposalLang, type ProposalTemplate } from "@shared/proposal/message";
import {
  ArrowUpDown,
  Banknote,
  ImagePlus,
  RotateCcw,
  X,
  BedDouble,
  Building2,
  CalendarDays,
  CircleDollarSign,
  HardHat,
  Layers3,
  MapPin,
  Maximize2,
  Percent,
  Save,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
} from "lucide-react";
import { money, stageText, statusText, streetAddress, unwrap } from "../lib/format";
import { Area, Button, Field, Modal, MultiPicker, Notice, Select, TextInput, ToggleChips } from "../components/ui";
import { filesToImages, urlToImage, type OfferImage } from "../lib/images";

const emptyFilters = () => ({
  districtIds: [] as string[],
  budgetMin: "",
  budgetMax: "",
  budgetCurrency: "AMD" as "AMD" | "USD",
  budgetBasis: "total" as "total" | "perM2",
  strict: false,
  rooms: [] as number[],
  roomsMinMode: false,
  areaMin: "",
  areaMax: "",
  floorMin: "",
  floorMax: "",
  payment: "any" as "any" | "full" | "installment",
  maxDownPaymentPercent: "",
  minTermMonths: "",
  maxMonthlyPayment: "",
  maxMarkupPercent: "",
  deliveryYearMax: "",
  stages: [] as string[],
  statuses: ["available", "reserved"] as ("available" | "reserved" | "sold" | "unknown")[],
  developerIds: [] as string[],
});

type FilterState = ReturnType<typeof emptyFilters>;

export function MatchPage() {
  const [districts, setDistricts] = useState<DistrictRow[]>([]);
  const [developers, setDevelopers] = useState<DeveloperRow[]>([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [sort, setSort] = useState<MatchSort>("price");
  const [hits, setHits] = useState<MatchHit[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [offer, setOffer] = useState<MatchHit | null>(null);
  const [optionIndex, setOptionIndex] = useState(0);
  const [lang, setLang] = useState<ProposalLang>("ru");
  const [template, setTemplate] = useState<ProposalTemplate>("card");
  const [includeFeatures, setIncludeFeatures] = useState(true);
  const [includeAddress, setIncludeAddress] = useState(true);
  const [includePayment, setIncludePayment] = useState(true);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [briefId, setBriefId] = useState<string | null>(null);
  const [briefName, setBriefName] = useState("");
  const [briefPhone, setBriefPhone] = useState("");
  const [briefNote, setBriefNote] = useState("");
  const [briefs, setBriefs] = useState<ClientBrief[]>([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [params] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    unwrap(window.realty.districts()).then(setDistricts);
    unwrap(window.realty.developers()).then(setDevelopers);
    unwrap(window.realty.briefs()).then(setBriefs).catch(() => setBriefs([]));
    unwrap(window.realty.settings()).then((value) => {
      setSettings(value);
      if (value.message_language) setLang(value.message_language as ProposalLang);
    });
  }, []);

  useEffect(() => {
    const id = params.get("brief");
    if (!id) return;
    unwrap(window.realty.brief(id))
      .then((brief) => {
        if (!brief) return;
        applyBrief(brief);
      })
      .catch((e) => setError(e.message));
  }, [params]);

  useEffect(() => {
    const district = params.get("district");
    const budgetMax = params.get("budgetMax");
    const currency = params.get("currency");
    if (!district && !budgetMax) return;
    setFilters((cur) => ({
      ...cur,
      districtIds: district ? [district] : cur.districtIds,
      budgetMax: budgetMax ?? cur.budgetMax,
      budgetCurrency: currency === "USD" || currency === "AMD" ? currency : cur.budgetCurrency,
    }));
  }, [params]);

  const payload = useMemo(() => ({
    districtIds: filters.districtIds,
    budgetMin: num(filters.budgetMin),
    budgetMax: num(filters.budgetMax),
    budgetCurrency: filters.budgetCurrency,
    budgetBasis: filters.budgetBasis,
    strict: filters.strict,
    rooms: filters.rooms,
    roomsMinMode: filters.roomsMinMode,
    areaMin: num(filters.areaMin),
    areaMax: num(filters.areaMax),
    floorMin: num(filters.floorMin),
    floorMax: num(filters.floorMax),
    payment: filters.payment,
    maxDownPaymentPercent: num(filters.maxDownPaymentPercent),
    minTermMonths: num(filters.minTermMonths),
    maxMonthlyPayment: num(filters.maxMonthlyPayment),
    maxMarkupPercent: num(filters.maxMarkupPercent),
    deliveryYearMax: num(filters.deliveryYearMax),
    stages: filters.stages,
    statuses: filters.statuses,
    developerIds: filters.developerIds,
    usdToAmd: null,
  }), [filters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      unwrap(window.realty.match(payload, sort)).then(setHits).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [payload, sort]);

  const exact = hits.filter((hit) => hit.kind === "exact");
  const near = hits.filter((hit) => hit.kind === "near");
  const complexHits = hits.filter((hit) => hit.kind === "complex");
  const compared = hits.filter((hit) => picked.includes(keyOf(hit)));
  const displayCurrency = settings.display_currency === "USD" ? "USD" : "AMD";

  function applyBrief(brief: ClientBrief) {
    setBriefId(brief.id);
    setBriefName(brief.name);
    setBriefPhone(brief.phone);
    setBriefNote(brief.note);
    setPicked(brief.shortlist);
    const f = brief.filters as Partial<FilterState>;
    setFilters({
      ...emptyFilters(),
      districtIds: Array.isArray(f.districtIds) ? f.districtIds as string[] : [],
      budgetMin: String(f.budgetMin ?? ""),
      budgetMax: String(f.budgetMax ?? ""),
      budgetCurrency: f.budgetCurrency === "USD" ? "USD" : "AMD",
      budgetBasis: f.budgetBasis === "perM2" ? "perM2" : "total",
      strict: Boolean(f.strict),
      rooms: Array.isArray(f.rooms) ? f.rooms as number[] : [],
      roomsMinMode: Boolean(f.roomsMinMode),
      areaMin: String(f.areaMin ?? ""),
      areaMax: String(f.areaMax ?? ""),
      floorMin: String(f.floorMin ?? ""),
      floorMax: String(f.floorMax ?? ""),
      payment: (f.payment as FilterState["payment"]) || "any",
      maxDownPaymentPercent: String(f.maxDownPaymentPercent ?? ""),
      minTermMonths: String(f.minTermMonths ?? ""),
      maxMonthlyPayment: String(f.maxMonthlyPayment ?? ""),
      maxMarkupPercent: String(f.maxMarkupPercent ?? ""),
      deliveryYearMax: String(f.deliveryYearMax ?? ""),
      stages: Array.isArray(f.stages) ? f.stages as string[] : [],
      statuses: Array.isArray(f.statuses) ? f.statuses as FilterState["statuses"] : ["available", "reserved"],
      developerIds: Array.isArray(f.developerIds) ? f.developerIds as string[] : [],
    });
  }

  async function saveBrief(proposalText?: string) {
    const saved = await unwrap(window.realty.saveBrief({
      id: briefId,
      name: briefName || "Клиент",
      phone: briefPhone,
      note: briefNote,
      filters,
      shortlist: picked,
      lastProposalAt: proposalText ? new Date().toISOString() : undefined,
      lastProposalText: proposalText,
    }));
    setBriefId(saved.id);
    setBriefName(saved.name);
    setSaveOpen(false);
    setBriefs(await unwrap(window.realty.briefs()));
  }

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Подбор для клиента</h1>
          <p className="text-muted">
            Точные совпадения, почти подходящие и ориентиры по ЖК без квартир.
            {briefId && briefName ? ` · Бриф: ${briefName}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {briefs.length > 0 && (
            <div className="w-52 space-y-1.5">
              <div className="text-xs text-muted">Загрузить бриф</div>
              <Select
                value={briefId || ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) {
                    setBriefId(null);
                    setFilters(emptyFilters());
                    setPicked([]);
                    navigate("/match");
                    return;
                  }
                  const brief = briefs.find((item) => item.id === id);
                  if (brief) applyBrief(brief);
                  navigate(`/match?brief=${id}`);
                }}
              >
                <option value="">Новый подбор</option>
                {briefs.map((brief) => <option key={brief.id} value={brief.id}>{brief.name}</option>)}
              </Select>
            </div>
          )}
          <Button variant="soft" onClick={() => setSaveOpen(true)}><Save size={14} /> Сохранить бриф</Button>
          <div className="w-52 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <ArrowUpDown size={14} className="text-accent-strong/70" />
              Сортировка
            </div>
            <Select value={sort} onChange={(e) => setSort(e.target.value as MatchSort)}>
              <option value="price">По цене</option>
              <option value="down">По минимальному взносу</option>
              <option value="monthly">По ежемесячному платежу</option>
              <option value="area">По площади</option>
              <option value="delivery">По сроку сдачи</option>
            </Select>
          </div>
        </div>
      </header>
      {error && <Notice>{error}</Notice>}
      <section className="relative z-20 space-y-3 rounded-3xl border border-line bg-card p-4">
        <Field as="div" label="Районы" icon={<MapPin size={14} />}>
          <ToggleChips
            allLabel="Все районы"
            options={districts.filter((d) => d.complexes > 0).map((d) => ({ value: d.id, label: d.name, hint: String(d.complexes) }))}
            value={filters.districtIds}
            onChange={(districtIds) => setFilters({ ...filters, districtIds })}
          />
        </Field>
        <div className="grid grid-cols-4 gap-3">
        <div className="col-span-2">
          <Field as="div" label="Застройщик" icon={<Building2 size={14} />}>
            <MultiPicker
              placeholder="Любой застройщик"
              searchPlaceholder="Найти застройщика"
              options={developers.map((d) => ({ value: d.id, label: d.name }))}
              value={filters.developerIds}
              onChange={(developerIds) => setFilters({ ...filters, developerIds })}
            />
          </Field>
        </div>
        <div className="space-y-2">
          <Field label={`Бюджет от (${filters.budgetBasis === "perM2" ? "за м²" : "за квартиру"})`} icon={<Wallet size={14} />}><TextInput value={filters.budgetMin} onChange={(e) => setFilters({ ...filters, budgetMin: e.target.value })} /></Field>
          <Field label={`Бюджет до (${filters.budgetBasis === "perM2" ? "за м²" : "за квартиру"})`} icon={<Wallet size={14} />}><TextInput value={filters.budgetMax} onChange={(e) => setFilters({ ...filters, budgetMax: e.target.value })} /></Field>
          <Field label="Бюджет — это" icon={<Wallet size={14} />}>
            <Select value={filters.budgetBasis} onChange={(e) => setFilters({ ...filters, budgetBasis: e.target.value as "total" | "perM2" })}>
              <option value="total">Вся стоимость квартиры</option>
              <option value="perM2">Цена за 1 м²</option>
            </Select>
          </Field>
        </div>
        <div className="space-y-2">
          <Field label="Валюта бюджета" icon={<CircleDollarSign size={14} />}><Select value={filters.budgetCurrency} onChange={(e) => setFilters({ ...filters, budgetCurrency: e.target.value as "AMD" | "USD" })}><option value="AMD">AMD</option><option value="USD">USD</option></Select></Field>
          <Field label="Комнаты" icon={<BedDouble size={14} />}>
            <div className="flex flex-wrap gap-1">
              {[1, 2, 3, 4].map((n) => <button key={n} className={`rounded-xl px-3 py-2 text-sm ${filters.rooms.includes(n) ? "bg-accent text-white" : "bg-soft"}`} onClick={() => setFilters({ ...filters, rooms: filters.rooms.includes(n) ? filters.rooms.filter((x) => x !== n) : [...filters.rooms, n] })}>{n}</button>)}
              <button className={`rounded-xl px-3 py-2 text-sm ${filters.roomsMinMode ? "bg-accent text-white" : "bg-soft"}`} onClick={() => setFilters({ ...filters, roomsMinMode: !filters.roomsMinMode })}>от N+</button>
            </div>
          </Field>
        </div>
        <Field label="Площадь от, м²" icon={<Maximize2 size={14} />}><TextInput value={filters.areaMin} onChange={(e) => setFilters({ ...filters, areaMin: e.target.value })} /></Field>
        <Field label="Площадь до, м²" icon={<Maximize2 size={14} />}><TextInput value={filters.areaMax} onChange={(e) => setFilters({ ...filters, areaMax: e.target.value })} /></Field>
        <Field label="Этаж от" icon={<Layers3 size={14} />}><TextInput value={filters.floorMin} onChange={(e) => setFilters({ ...filters, floorMin: e.target.value })} /></Field>
        <Field label="Этаж до" icon={<Layers3 size={14} />}><TextInput value={filters.floorMax} onChange={(e) => setFilters({ ...filters, floorMax: e.target.value })} /></Field>
        <Field label="Оплата" icon={<Banknote size={14} />}>
          <Select value={filters.payment} onChange={(e) => setFilters({ ...filters, payment: e.target.value as "any" | "full" | "installment" })}>
            <option value="any">Любая</option>
            <option value="full">Полная</option>
            <option value="installment">Рассрочка</option>
          </Select>
        </Field>
        <Field label="Взнос не больше, %" icon={<Percent size={14} />}><TextInput value={filters.maxDownPaymentPercent} onChange={(e) => setFilters({ ...filters, maxDownPaymentPercent: e.target.value })} /></Field>
        <Field label="Срок не меньше, мес." icon={<CalendarDays size={14} />}><TextInput value={filters.minTermMonths} onChange={(e) => setFilters({ ...filters, minTermMonths: e.target.value })} /></Field>
        <Field label="Платёж не больше" icon={<Banknote size={14} />}><TextInput value={filters.maxMonthlyPayment} onChange={(e) => setFilters({ ...filters, maxMonthlyPayment: e.target.value })} /></Field>
        <Field label="Удорожание не больше, %" icon={<Percent size={14} />}><TextInput value={filters.maxMarkupPercent} onChange={(e) => setFilters({ ...filters, maxMarkupPercent: e.target.value })} /></Field>
        <Field label="Сдача не позже года" icon={<CalendarDays size={14} />}><TextInput value={filters.deliveryYearMax} onChange={(e) => setFilters({ ...filters, deliveryYearMax: e.target.value })} /></Field>
        <Field label="Стадия" icon={<HardHat size={14} />}>
          <Select value={filters.stages[0] || ""} onChange={(e) => setFilters({ ...filters, stages: e.target.value ? [e.target.value] : [] })}>
            <option value="">Любая</option>
            {Object.entries(stageText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Статус квартиры" icon={<ShieldCheck size={14} />}>
          <Select value={filters.statuses.join(",")} onChange={(e) => setFilters({ ...filters, statuses: e.target.value.split(",") as ("available" | "reserved")[] })}>
            <option value="available,reserved">Свободные и бронь</option>
            <option value="available">Только свободные</option>
            <option value="available,reserved,unknown">Включая непроверенные</option>
          </Select>
        </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={filters.strict} onChange={(e) => setFilters({ ...filters, strict: e.target.checked })} />
          Только точные совпадения (без «почти подходит» и ориентиров по ЖК без квартир)
        </label>
        <p className="text-sm text-muted">Ищем: {summary(filters, districts)}</p>
      </section>

      {hits.length === 0 ? (
        <p className="rounded-3xl border border-line bg-card px-4 py-6 text-sm text-muted">Ничего не нашлось даже среди ориентиров. Ослабьте район, бюджет или комнаты — либо дозаполните квартиры в редакторе.</p>
      ) : (
        <>
          <Group title={`Точное совпадение · ${exact.length}`} icon={<ShieldCheck size={18} />} hits={exact} picked={picked} toggle={(id) => setPicked((cur) => cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-4))} onOffer={(hit) => { setOffer(hit); setOptionIndex(0); }} />
          <Group title={`Почти подходит · ${near.length}`} icon={<Sparkles size={18} />} hits={near} picked={picked} toggle={(id) => setPicked((cur) => cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-4))} onOffer={(hit) => { setOffer(hit); setOptionIndex(0); }} hint="Мягкие отклонения: можно ослабить фильтр или уточнить у застройщика." />
          <Group title={`Ориентир по ЖК · ${complexHits.length}`} icon={<Building2 size={18} />} hits={complexHits} picked={picked} toggle={(id) => setPicked((cur) => cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-4))} onOffer={(hit) => { setOffer(hit); setOptionIndex(0); }} hint="В базе нет карточек квартир — это ориентир по комплексу, не подтверждённая квартира." />
        </>
      )}

      {compared.length > 1 && (
        <section className="overflow-auto rounded-3xl border border-line bg-card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Scale size={18} className="text-accent-strong" /> Сравнение</h2>
          <table className="w-full text-sm">
            <thead><tr>{compared.map((hit) => <th key={keyOf(hit)} className="px-3 py-2 text-left">{hit.unit.complexName}</th>)}</tr></thead>
            <tbody>
              {["districtName", "developerName", "area", "floor", "rooms"].map((field) => (
                <tr key={field} className="border-t border-line">{compared.map((hit) => <td key={keyOf(hit)} className="px-3 py-2">{String((hit.unit as unknown as Record<string, unknown>)[field] ?? "—")}</td>)}</tr>
              ))}
              <tr className="border-t border-line">{compared.map((hit) => <td key={keyOf(hit)} className="px-3 py-2">{hit.priceLabel}: {hit.priceAmd == null ? "—" : money(hit.priceAmd, displayCurrency)}</td>)}</tr>
            </tbody>
          </table>
        </section>
      )}

      {offer && (
        <Modal title="Предложение клиенту" wide onClose={() => setOffer(null)}>
          <OfferBody
            hit={offer}
            optionIndex={optionIndex}
            setOptionIndex={setOptionIndex}
            lang={lang}
            setLang={setLang}
            template={template}
            setTemplate={setTemplate}
            includeFeatures={includeFeatures}
            setIncludeFeatures={setIncludeFeatures}
            includeAddress={includeAddress}
            setIncludeAddress={setIncludeAddress}
            includePayment={includePayment}
            setIncludePayment={setIncludePayment}
            settings={settings}
            onCopied={async (text) => {
              if (briefId || briefName) await saveBrief(text);
            }}
          />
        </Modal>
      )}

      {saveOpen && (
        <Modal title="Сохранить бриф клиента" onClose={() => setSaveOpen(false)}>
          <div className="space-y-3">
            <Field label="Имя" icon={<UserRound size={14} />}><TextInput value={briefName} onChange={(e) => setBriefName(e.target.value)} placeholder="Имя клиента" /></Field>
            <Field label="Телефон"><TextInput value={briefPhone} onChange={(e) => setBriefPhone(e.target.value)} /></Field>
            <Field label="Заметка"><TextInput value={briefNote} onChange={(e) => setBriefNote(e.target.value)} /></Field>
            <p className="text-sm text-muted">Сохранятся текущие фильтры и shortlist сравнения ({picked.length}).</p>
            <div className="flex gap-2">
              <Button onClick={() => saveBrief().catch((e) => setError(e.message))}>Сохранить</Button>
              <Button variant="ghost" onClick={() => setSaveOpen(false)}>Отмена</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Group({ title, icon, hits, picked, toggle, onOffer, hint }: {
  title: string; icon: ReactNode; hits: MatchHit[]; picked: string[]; toggle: (id: string) => void; onOffer: (hit: MatchHit) => void; hint?: string;
}) {
  if (!hits.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <span className="text-accent-strong">{icon}</span>
        {title}
      </h2>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {hits.slice(0, 40).map((hit) => {
        const id = keyOf(hit);
        const option = hit.options.find((item) => item.calc?.monthlyPayment) ?? hit.options[0];
        const address = streetAddress(hit.unit.address, hit.unit.districtName);
        return (
          <article key={id} className="grid grid-cols-[120px_1fr_auto] gap-4 rounded-3xl border border-line bg-card p-3">
            <div className="h-24 overflow-hidden rounded-2xl bg-soft">{hit.unit.photoId && <img src={`media://photo/${hit.unit.photoId}`} alt="" className="h-full w-full object-cover" />}</div>
            <div className="text-sm">
              <div className="font-semibold">{hit.unit.complexName} · {hit.unit.developerName}
                <span className="ml-2 text-xs font-normal text-muted">fit {hit.fitScore}</span>
              </div>
              <div className="flex items-center gap-1 text-muted"><MapPin size={13} /> {hit.unit.districtName}{address && ` · ${address}`}</div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-muted">
                <span className="inline-flex items-center gap-1"><BedDouble size={13} /> {hit.unit.rooms ? `${hit.unit.rooms} комн.` : hit.kind === "complex" ? "квартиры не загружены" : "комнаты не указаны"}</span>
                <span className="inline-flex items-center gap-1"><Maximize2 size={13} /> {hit.unit.area ? `${hit.unit.area} м²` : "площадь не указана"}</span>
                <span className="inline-flex items-center gap-1"><Layers3 size={13} /> этаж {hit.unit.floor ?? "—"}</span>
                <span className="inline-flex items-center gap-1"><ShieldCheck size={13} /> {statusText[hit.unit.status]}</span>
              </div>
              <div className="mt-1 inline-flex items-center gap-1"><Banknote size={13} className="text-accent-strong" /> {hit.priceLabel}: {hit.unit.totalPrice != null ? money(hit.unit.totalPrice, hit.unit.currency) : hit.unit.pricePerM2 != null ? `${money(hit.unit.pricePerM2, hit.unit.currency)} / м²` : hit.unit.complexPriceMin != null ? `от ${money(hit.unit.complexPriceMin, hit.unit.currency)} / м²` : "нет цены"}</div>
              <div className="text-muted">Взнос: {option?.calc?.downPaymentAmount ? money(option.calc.downPaymentAmount, option.calc.currency) : "—"} · срок: {option?.calc ? `${option.programName}` : "—"} · платёж: {option?.calc?.monthlyPayment ? money(option.calc.monthlyPayment, option.calc.currency) : "не рассчитан"} · переплата: {option?.calc?.overpay != null ? money(option.calc.overpay, option.calc.currency) : "—"}</div>
              {hit.reasons.length > 0 && <div className="mt-1 text-accent-strong">Почему: {hit.reasons.join(" · ")}</div>}
              {hit.mismatches.length > 0 && <div className="mt-1 text-warn">Отклонения: {hit.mismatches.join("; ")}</div>}
              {hit.options.filter((item) => item.insufficient.length).slice(0, 2).map((item) => <div key={item.programName} className="text-warn">{item.programName}: {item.insufficient.join(", ")}</div>)}
            </div>
            <div className="flex flex-col gap-2">
              <Button variant="soft" onClick={() => toggle(id)}><Scale size={14} /> {picked.includes(id) ? "В сравнении" : "Сравнить"}</Button>
              <Button onClick={() => onOffer(hit)}><Send size={14} /> Создать предложение</Button>
            </div>
          </article>
        );
      })}
    </section>
  );
}

const pdfText = {
  ru: { complex: "ЖК", offer: "Предложение", photos: "Фото и планировки", area: "Площадь", rooms: "Комнаты", floor: "Этаж", price: "Стоимость", down: "Первоначальный взнос", term: "Срок", monthly: "Платёж в месяц", total: "Итоговая стоимость", months: "мес." },
  hy: { complex: "Համալիր", offer: "Առաջարկ", photos: "Լուսանկարներ և հատակագծեր", area: "Մակերես", rooms: "Սենյակներ", floor: "Հարկ", price: "Արժեք", down: "Կանխավճար", term: "Ժամկետ", monthly: "Ամսական վճար", total: "Ընդհանուր արժեք", months: "ամիս" },
  en: { complex: "Project", offer: "Offer", photos: "Photos and floor plans", area: "Area", rooms: "Bedrooms", floor: "Floor", price: "Price", down: "Down payment", term: "Term", monthly: "Monthly payment", total: "Total price", months: "months" },
} as const;

function OfferBody(props: {
  hit: MatchHit; optionIndex: number; setOptionIndex: (n: number) => void; lang: ProposalLang; setLang: (v: ProposalLang) => void;
  template: ProposalTemplate; setTemplate: (v: ProposalTemplate) => void; includeFeatures: boolean; setIncludeFeatures: (v: boolean) => void;
  includeAddress: boolean; setIncludeAddress: (v: boolean) => void; includePayment: boolean; setIncludePayment: (v: boolean) => void;
  settings: Record<string, string>; onCopied?: (text: string) => void;
}) {
  const option = props.hit.options[props.optionIndex] ?? props.hit.options[0];
  const unit = props.hit.unit;
  const calc = option?.calc;
  const generated = buildProposal({
    lang: props.lang,
    template: props.template,
    includeFeatures: props.includeFeatures,
    includeAddress: props.includeAddress,
    includePayment: props.includePayment,
    complexName: unit.complexName,
    developer: unit.developerName,
    district: unit.districtName,
    address: unit.address,
    area: unit.area ? `${unit.area} м²` : null,
    rooms: unit.rooms ? String(unit.rooms) : null,
    floor: unit.floor ? String(unit.floor) : null,
    price: unit.totalPrice != null ? money(unit.totalPrice, unit.currency) : unit.pricePerM2 != null ? `${money(unit.pricePerM2, unit.currency)} / м²` : null,
    downPayment: calc?.downPaymentAmount ? `${money(calc.downPaymentAmount, calc.currency)}${calc.downPaymentPercent ? ` (${calc.downPaymentPercent}%)` : ""}` : null,
    term: calc && option?.programName ? option.programName : null,
    monthly: calc?.monthlyPayment ? money(calc.monthlyPayment, calc.currency) : null,
    markup: calc?.overpay && calc.overpay !== "0" ? money(calc.overpay, calc.currency) : null,
    features: [unit.features, props.settings.template_footer].filter(Boolean).join("\n"),
    delivery: unit.deliveryLabel || null,
    brokerName: props.settings.broker_name || "",
    brokerPhone: props.settings.broker_phone || "",
    warnings: option?.insufficient ?? [],
    roomsCount: unit.rooms,
    floorNumber: unit.floor,
    downPercent: option?.programId && calc?.downPaymentPercent ? String(Number(calc.downPaymentPercent)) : null,
    termMonths: option?.termMonths ?? null,
  });

  // The broker can edit the text. While it is untouched it follows the options; after an edit it stays as typed.
  const [draft, setDraft] = useState(generated);
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (!edited) setDraft(generated);
  }, [generated, edited]);

  const [images, setImages] = useState<OfferImage[]>([]);
  const [complexPhotos, setComplexPhotos] = useState<{ id: string; isPrimary: number }[]>([]);
  const [imageError, setImageError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pdfPath, setPdfPath] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function addFiles(files: File[]) {
    if (!files.length) return;
    const { images: added, failed } = await filesToImages(files);
    setImages((cur) => [...cur, ...added]);
    setImageError(failed.length ? `Не удалось прочитать: ${failed.join(", ")}. Подойдут JPG, PNG, WebP.` : "");
  }

  async function addComplexPhoto(id: string) {
    try {
      const image = await urlToImage(`media://photo/${id}`, "Фото ЖК");
      setImages((cur) => [...cur, image]);
    } catch (e) {
      setImageError((e as Error).message);
    }
  }

  useEffect(() => {
    let alive = true;
    unwrap(window.realty.complex(unit.complexId)).then(async (details) => {
      if (!alive || !details) return;
      setComplexPhotos(details.photos.map((photo) => ({ id: photo.id, isPrimary: photo.isPrimary })));
      const primary = details.photos.find((photo) => photo.isPrimary) ?? details.photos[0];
      if (primary) {
        try {
          const image = await urlToImage(`media://photo/${primary.id}`, "Фото ЖК");
          if (alive) setImages((cur) => (cur.length ? cur : [image]));
        } catch {
          /* the main photo is optional */
        }
      }
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [unit.complexId]);

  // Ctrl/Cmd+V with an image in the clipboard (for example a copied floor plan from the web)
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
      if (!files.length) return;
      event.preventDefault();
      addFiles(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  function move(index: number, delta: number) {
    setImages((cur) => {
      const next = [...cur];
      const target = index + delta;
      if (target < 0 || target >= next.length) return cur;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function makePdf() {
    setBusy(true);
    setPdfPath("");
    try {
      const l = pdfText[props.lang];
      const finalPrice = calc?.finalPrice && calc.finalPrice !== calc.basePrice ? money(calc.finalPrice, calc.currency) : "";
      const result = await unwrap(window.realty.pdf({
        theme: document.documentElement.dataset.theme || "pink",
        title: `${l.complex} ${unit.complexName}`,
        subtitle: [unit.developerName, unit.districtName, props.includeAddress ? streetAddress(unit.address, unit.districtName) : ""].filter(Boolean).join(" · "),
        broker: [props.settings.broker_name, props.settings.broker_phone].filter(Boolean).join(" · "),
        textHeading: l.offer,
        imagesHeading: l.photos,
        rows: [
          { label: l.area, value: unit.area ? `${unit.area} м²` : "" },
          { label: l.rooms, value: unit.rooms ? String(unit.rooms) : "" },
          { label: l.floor, value: unit.floor ? String(unit.floor) : "" },
          { label: l.price, value: unit.totalPrice != null ? money(unit.totalPrice, unit.currency) : "" },
          ...(props.includePayment ? [
            { label: l.down, value: calc?.downPaymentAmount ? money(calc.downPaymentAmount, calc.currency) : "" },
            { label: l.term, value: option?.termMonths ? `${option.termMonths} ${l.months}` : "" },
            { label: l.monthly, value: calc?.monthlyPayment && option?.programId ? money(calc.monthlyPayment, calc.currency) : "" },
            { label: l.total, value: option?.programId ? finalPrice : "" },
          ] : []),
        ],
        body: draft,
        images: images.map((image) => image.dataUrl),
      }));
      if (result) setPdfPath(result);
    } catch (e) {
      setImageError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-[1fr_300px] gap-5">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Select value={props.lang} onChange={(e) => props.setLang(e.target.value as ProposalLang)}><option value="ru">Русский</option><option value="hy">Հայերեն</option><option value="en">English</option></Select>
          <Select value={props.template} onChange={(e) => props.setTemplate(e.target.value as ProposalTemplate)}>
            <option value="card">Карточка с эмодзи (как в WhatsApp)</option>
            <option value="short">Коротко для WhatsApp</option>
            <option value="full">Подробное предложение</option>
          </Select>
          <Select value={String(props.optionIndex)} onChange={(e) => props.setOptionIndex(Number(e.target.value))}>
            {props.hit.options.map((item, index) => <option key={item.programName + index} value={index}>{item.programName}</option>)}
          </Select>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={props.includeFeatures} onChange={(e) => props.setIncludeFeatures(e.target.checked)} />Дополнительные сведения</label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={props.includeAddress} onChange={(e) => props.setIncludeAddress(e.target.checked)} />Адрес</label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={props.includePayment} onChange={(e) => props.setIncludePayment(e.target.checked)} />Условия оплаты</label>
        </div>
        {(option?.insufficient.length ?? 0) > 0 && <Notice>{option?.insufficient.join(". ")}</Notice>}
        <Area
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setEdited(true); }}
          className="min-h-[340px] text-sm leading-relaxed"
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => {
            navigator.clipboard.writeText(draft);
            props.onCopied?.(draft);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}>{copied ? "Скопировано" : "Скопировать"}</Button>
          <Button variant="soft" disabled={busy} onClick={makePdf}>{busy ? "Создаю PDF…" : `Создать PDF${images.length ? ` (фото: ${images.length})` : ""}`}</Button>
          {edited && (
            <Button variant="ghost" onClick={() => { setEdited(false); setDraft(generated); }}><RotateCcw size={14} /> Вернуть шаблон</Button>
          )}
        </div>
        {pdfPath && <Notice tone="ok">PDF сохранён: {pdfPath}</Notice>}
        {edited && <p className="text-xs text-muted">Текст изменён вручную: смена языка, шаблона или условий его не перезапишет, пока не нажмёте «Вернуть шаблон».</p>}
      </div>

      <aside
        className="space-y-3"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); addFiles(Array.from(e.dataTransfer.files)); }}
      >
        <div className="text-sm font-semibold">Фото и планировки в PDF</div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed border-line px-3 py-5 text-center text-sm text-muted hover:bg-soft"
        >
          <ImagePlus size={20} className="text-accent-strong" />
          Выбрать файлы, перетащить сюда или вставить из буфера (Ctrl/⌘+V)
        </button>
        {imageError && <Notice>{imageError}</Notice>}
        {images.length === 0 && <p className="text-xs text-muted">Пока без фотографий — PDF будет только с текстом.</p>}
        <div className="grid grid-cols-2 gap-2">
          {images.map((image, index) => (
            <div key={image.id} className="group relative overflow-hidden rounded-xl bg-soft">
              <img src={image.dataUrl} alt={image.name} className="h-24 w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/40 px-1 py-0.5 text-xs text-white">
                <button type="button" title="Левее" onClick={() => move(index, -1)} disabled={index === 0}>←</button>
                <span>{index + 1}</span>
                <button type="button" title="Правее" onClick={() => move(index, 1)} disabled={index === images.length - 1}>→</button>
              </div>
              <button
                type="button"
                title="Убрать"
                onClick={() => setImages((cur) => cur.filter((item) => item.id !== image.id))}
                className="absolute right-1 top-1 rounded-full bg-black/50 p-0.5 text-white"
              ><X size={12} /></button>
            </div>
          ))}
        </div>
        {complexPhotos.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs text-muted">Фото этого ЖК из базы (нажмите, чтобы добавить)</div>
            <div className="flex flex-wrap gap-1.5">
              {complexPhotos.map((photo) => (
                <button key={photo.id} type="button" onClick={() => addComplexPhoto(photo.id)} className="h-12 w-16 overflow-hidden rounded-lg bg-soft">
                  <img src={`media://photo/${photo.id}`} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function summary(filters: FilterState, districts: DistrictRow[]) {
  const parts: string[] = [];
  const names = districts.filter((d) => filters.districtIds.includes(d.id)).map((d) => d.name);
  parts.push(names.length ? names.join(", ") : "все районы");
  if (filters.rooms.length) parts.push(`${filters.rooms.join(", ")}${filters.roomsMinMode ? "+" : ""} комн.`);
  if (filters.areaMin || filters.areaMax) parts.push(`площадь ${filters.areaMin || "…"}–${filters.areaMax || "…"} м²`);
  if (filters.budgetMin || filters.budgetMax) {
    const unit = filters.budgetCurrency === "USD" ? "$" : "֏";
    const basis = filters.budgetBasis === "perM2" ? "за 1 м²" : "за всю квартиру";
    parts.push(`бюджет ${filters.budgetMin || "…"}–${filters.budgetMax || "…"} ${unit} ${basis}`);
  }
  parts.push(filters.strict ? "строго" : "с мягкими отклонениями");
  return parts.join(" · ");
}

function keyOf(hit: MatchHit) {
  return `${hit.unit.complexId}:${hit.unit.apartmentId ?? "complex"}`;
}
function num(value: string) {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
