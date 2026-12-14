import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Building2, CalendarDays, CheckCircle2, Eye, Globe, HardHat, Layers3, MapPin, TextCursorInput } from "lucide-react";
import { completeness } from "@shared/completeness/completeness";
import { basisText, floors, markupText, money, stageText, statusText, unwrap } from "../lib/format";
import { Area, Button, Empty, Field, Notice, Select, TextInput } from "../components/ui";

const tabs = ["Обзор", "Фото", "Квартиры", "Цены", "Рассрочка", "Контакты", "История"] as const;

export function ComplexPage() {
  const { id = "" } = useParams();
  const [data, setData] = useState<ComplexDetails | null>(null);
  const [districts, setDistricts] = useState<DistrictRow[]>([]);
  const [developers, setDevelopers] = useState<DeveloperRow[]>([]);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Обзор");
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"table" | "cards">("table");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [scrape, setScrape] = useState<{ runId: string; message: string; diff: { field: string; label: string; before: string; after: string }[] } | null>(null);
  const navigate = useNavigate();

  const load = () => unwrap(window.realty.complex(id)).then((value) => setData(value)).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    unwrap(window.realty.districts()).then(setDistricts);
    unwrap(window.realty.developers()).then(setDevelopers);
  }, [id]);

  const report = useMemo(() => {
    if (!data) return null;
    return completeness({
      pricePerM2Min: data.pricePerM2Min,
      pricePerM2Max: data.pricePerM2Max,
      apartmentCount: data.apartments.length,
      availableLikeCount: data.apartments.filter((unit) => unit.status === "available" || unit.status === "reserved").length,
      apartmentsWithBasics: data.apartments.filter((unit) => unit.rooms != null && unit.area != null && unit.status !== "unknown").length,
      programCount: data.programs.length,
      deliveryYearFrom: data.deliveryYearFrom,
      deliveryYearTo: data.deliveryYearTo,
      deliveryLabel: data.deliveryLabel,
      constructionStage: data.constructionStage,
      contactCount: data.contacts.length,
      developerPhone: data.developerPhone,
      lastVerifiedAt: data.lastVerifiedAt,
    });
  }, [data]);

  if (error) return <p className="text-danger">{error}</p>;
  if (!data || !report) return <p className="text-muted">Загрузка…</p>;

  const save = (patch: Record<string, unknown>) => {
    setData({ ...data, ...patch } as ComplexDetails);
    unwrap(window.realty.updateComplex(id, patch)).catch((e) => setError(e.message));
  };

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <button className="text-sm text-muted" onClick={() => navigate(-1)}>Назад</button>
          <h1 className="text-3xl font-semibold">{data.name}</h1>
          <p className="text-muted">{data.developerName} · {data.districtName} · обновлено {new Date(data.updatedAt).toLocaleString("ru-RU")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => navigate(`/complexes/${id}`)}><Eye size={14} /> Карточка</Button>
          <Button variant="soft" onClick={async () => {
            await unwrap(window.realty.markVerified(id));
            load();
          }}><CheckCircle2 size={14} /> Отметить проверенным</Button>
          <Button variant="danger" onClick={async () => {
            if (!confirm(`Удалить «${data.name}»?`)) return;
            await unwrap(window.realty.deleteComplex(id));
            navigate("/editor");
          }}>Удалить ЖК</Button>
        </div>
      </header>
      {data.dataStatus === "incomplete" && <Notice>В презентации есть только название, район и застройщик. Цены и квартиры не заполнены, потому что их не было в источнике.</Notice>}
      <section className="rounded-3xl border border-line bg-card p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Готовность к подбору · {report.percent}%</h2>
          <span className="text-xs text-muted">{report.dataStatus}</span>
        </div>
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-soft">
          <div className="h-full rounded-full bg-accent" style={{ width: `${report.percent}%` }} />
        </div>
        {report.gaps.length === 0 ? (
          <p className="text-sm text-muted">Все ключевые поля для матчинга заполнены.</p>
        ) : (
          <ul className="space-y-1 text-sm text-muted">
            {report.gaps.map((gap) => <li key={gap.id}>· {gap.label}</li>)}
          </ul>
        )}
      </section>
      <div className="flex gap-2">
        {tabs.map((item) => <button key={item} className={`rounded-full px-3 py-1.5 text-sm ${tab === item ? "bg-accent text-white" : "bg-card"}`} onClick={() => setTab(item)}>{item}</button>)}
      </div>

      {tab === "Обзор" && (
        <section className="grid grid-cols-2 gap-4">
          <Field label="Название" icon={<TextCursorInput size={14} />}><TextInput defaultValue={data.name} onBlur={(e) => save({ name: e.target.value })} /></Field>
          <Field label="Застройщик" icon={<Building2 size={14} />}>
            <Select defaultValue={data.developerId} onChange={(e) => save({ developerId: e.target.value })}>
              {developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Район" icon={<MapPin size={14} />}>
            <Select defaultValue={data.districtId} onChange={(e) => save({ districtId: e.target.value })}>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Точный адрес" icon={<MapPin size={14} />}><TextInput defaultValue={data.address} onBlur={(e) => save({ address: e.target.value })} /></Field>
          <Field label="Сайт" icon={<Globe size={14} />}><TextInput defaultValue={data.website ?? ""} onBlur={(e) => save({ website: e.target.value })} /></Field>
          <Field label="Стадия" icon={<HardHat size={14} />}>
            <Select defaultValue={data.constructionStage} onChange={(e) => save({ constructionStage: e.target.value })}>
              {Object.entries(stageText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Select>
          </Field>
          <Field label="Этажей от" icon={<Layers3 size={14} />}><TextInput defaultValue={data.floorsMin ?? ""} onBlur={(e) => save({ floorsMin: e.target.value })} /></Field>
          <Field label="Этажей до" icon={<Layers3 size={14} />}><TextInput defaultValue={data.floorsMax ?? ""} onBlur={(e) => save({ floorsMax: e.target.value })} /></Field>
          <Field label="Корпусов" icon={<Building2 size={14} />}><TextInput defaultValue={data.buildingsCount ?? ""} onBlur={(e) => save({ buildingsCount: e.target.value })} /></Field>
          <Field label="Срок сдачи" icon={<CalendarDays size={14} />}><TextInput defaultValue={data.deliveryLabel} onBlur={(e) => save({ deliveryLabel: e.target.value })} /></Field>
          <Field label="Сдача, год от" icon={<CalendarDays size={14} />}><TextInput defaultValue={data.deliveryYearFrom ?? ""} onBlur={(e) => save({ deliveryYearFrom: e.target.value })} /></Field>
          <Field label="Сдача, год до" icon={<CalendarDays size={14} />}><TextInput defaultValue={data.deliveryYearTo ?? ""} onBlur={(e) => save({ deliveryYearTo: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Особенности"><Area defaultValue={data.features} onBlur={(e) => save({ features: e.target.value })} /></Field></div>
          <div className="col-span-2"><Field label="Описание"><Area defaultValue={data.description} onBlur={(e) => save({ description: e.target.value })} /></Field></div>
          {data.sourceExcerpt && <div className="col-span-2 rounded-2xl bg-soft p-4 text-sm">Как в презентации: {data.sourceExcerpt}</div>}
          {data.sourceNote && <div className="col-span-2 text-sm text-muted">{data.sourceNote}</div>}
          {data.buildings.length > 0 && (
            <div className="col-span-2 space-y-2">
              <h3 className="font-medium">Корпуса</h3>
              {data.buildings.map((b) => <div key={b.id} className="rounded-2xl border border-line px-3 py-2 text-sm">{b.name} · {b.floors ?? "этажность не указана"} · {b.deliveryLabel || "сдача не указана"} {b.notes && `· ${b.notes}`}</div>)}
            </div>
          )}
        </section>
      )}

      {tab === "Фото" && (
        <section className="space-y-4">
          <Button onClick={async () => { await unwrap(window.realty.addPhotos(id)); load(); }}>Загрузить с компьютера</Button>
          {data.photos.length === 0 && <Empty>Фотографий нет. Они сохраняются в папке приложения и остаются после перезапуска.</Empty>}
          <div className="grid grid-cols-3 gap-3">
            {data.photos.map((photo, index) => (
              <div key={photo.id} className="overflow-hidden rounded-3xl border border-line bg-card">
                <img src={`media://photo/${photo.id}`} alt="" className="h-44 w-full object-cover" />
                <div className="flex gap-2 p-2 text-xs">
                  <button onClick={async () => { await unwrap(window.realty.setPrimary(photo.id)); load(); }}>{photo.isPrimary ? "Главное" : "Сделать главным"}</button>
                  <button disabled={index === 0} onClick={async () => {
                    const ids = data.photos.map((p) => p.id);
                    [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
                    await unwrap(window.realty.reorderPhotos(id, ids));
                    load();
                  }}>Выше</button>
                  <button onClick={async () => {
                    const ids = data.photos.map((p) => p.id);
                    if (index === ids.length - 1) return;
                    [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]];
                    await unwrap(window.realty.reorderPhotos(id, ids));
                    load();
                  }}>Ниже</button>
                  <button className="text-danger" onClick={async () => { await unwrap(window.realty.deletePhoto(photo.id)); load(); }}>Удалить</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "Квартиры" && (
        <Apartments data={data} mode={mode} setMode={setMode} query={query} setQuery={setQuery} selected={selected} setSelected={setSelected} reload={load} />
      )}

      {tab === "Цены" && (
        <section className="grid max-w-3xl grid-cols-2 gap-4">
          <Field label="Валюта цены м²"><Select defaultValue={data.priceCurrency} onChange={(e) => save({ priceCurrency: e.target.value })}><option value="AMD">AMD</option><option value="USD">USD</option></Select></Field>
          <div />
          <Field label="Стоимость м² от"><TextInput defaultValue={data.pricePerM2Min ?? ""} onBlur={(e) => save({ pricePerM2Min: e.target.value })} /></Field>
          <Field label="Стоимость м² до"><TextInput defaultValue={data.pricePerM2Max ?? ""} onBlur={(e) => save({ pricePerM2Max: e.target.value })} /></Field>
          <Field label="Площадь от"><TextInput defaultValue={data.areaMin ?? ""} onBlur={(e) => save({ areaMin: e.target.value })} /></Field>
          <Field label="Площадь до"><TextInput defaultValue={data.areaMax ?? ""} onBlur={(e) => save({ areaMax: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Комментарий к цене"><Area defaultValue={data.priceNote} onBlur={(e) => save({ priceNote: e.target.value })} /></Field></div>
          <p className="col-span-2 text-sm text-muted">Минимальная и максимальная стоимость квартиры считаются из цены м² и площади, когда обе границы известны: {data.pricePerM2Min && data.areaMin ? money(Math.round(data.pricePerM2Min * data.areaMin), data.priceCurrency) : "недостаточно данных"} — {data.pricePerM2Max && data.areaMax ? money(Math.round((data.pricePerM2Max) * data.areaMax), data.priceCurrency) : "недостаточно данных"}. У разных квартир цена м² может отличаться: она задаётся в карточке квартиры.</p>
        </section>
      )}

      {tab === "Рассрочка" && <Programs data={data} reload={load} />}

      {tab === "Контакты" && (
        <section className="max-w-3xl space-y-4">
          <div className="rounded-3xl border border-line bg-card p-4 text-sm">
            <div>Застройщик: {data.developerName}</div>
            <div>Телефон застройщика: {data.developerPhone || "не указан"}</div>
            <div>Сайт застройщика: {data.developerWebsite || data.website || "не указан"}</div>
            {data.contacts.map((c) => <div key={c.id} className="mt-2">{c.role}: {c.phone} {c.note && `· ${c.note}`}</div>)}
          </div>
          <Field label="Паркинг"><Area defaultValue={data.parkingNote} onBlur={(e) => save({ parkingNote: e.target.value })} /></Field>
          <Field label="Инфраструктура"><Area defaultValue={data.infrastructureNote} onBlur={(e) => save({ infrastructureNote: e.target.value })} /></Field>
          <h3 className="font-medium">Обновление с сайта</h3>
          <SourceBox complexId={id} sources={data.sources} onDone={setScrape} reload={load} />
          {scrape && (
            <div className="space-y-2 rounded-3xl border border-line p-4 text-sm">
              <div>{scrape.message}</div>
              {scrape.diff.length === 0 && <div className="text-muted">Отличий, которые можно записать, нет.</div>}
              {scrape.diff.map((item) => <div key={item.field}>{item.label}: {item.before || "пусто"} → {item.after.slice(0, 240)}</div>)}
              {scrape.diff.length > 0 && <Button onClick={async () => {
                const price = scrape.diff.find((item) => item.field === "pricePerM2Min");
                const apartments = scrape.diff.find((item) => item.field === "apartments");
                await unwrap(window.realty.applyScrape({ runId: scrape.runId, complexId: id, pricePerM2Min: price?.after, apartments: apartments ? JSON.parse(apartments.after) : [] }));
                setScrape(null);
                load();
              }}>Подтвердить обновление</Button>}
            </div>
          )}
        </section>
      )}

      {tab === "История" && (
        <section className="space-y-4">
          <p className="text-sm text-muted">Последняя проверка карточки: {data.lastVerifiedAt || "не отмечена"}. Этажность в карточке: {floors(data.floorsMin, data.floorsMax)}.</p>
          {data.history.length === 0 && data.prices.length === 0 && <Empty>Изменений после загрузки презентации ещё не было.</Empty>}
          {data.prices.map((item) => <div key={item.id} className="rounded-2xl border border-line px-4 py-3 text-sm">{new Date(item.changedAt).toLocaleString("ru-RU")} · {item.field}: {item.oldValue || "—"} → {item.newValue || "—"}</div>)}
          {data.history.map((item) => <div key={item.id} className="text-sm text-muted">{new Date(item.createdAt).toLocaleString("ru-RU")} · {item.summary}</div>)}
          {data.runs.map((run) => <div key={run.id} className="text-sm">{new Date(run.startedAt).toLocaleString("ru-RU")} · проверка сайта: {run.status}. {run.message}</div>)}
        </section>
      )}
    </div>
  );
}

function Apartments({ data, mode, setMode, query, setQuery, selected, setSelected, reload }: {
  data: ComplexDetails; mode: "table" | "cards"; setMode: (v: "table" | "cards") => void; query: string; setQuery: (v: string) => void; selected: string[]; setSelected: (v: string[]) => void; reload: () => void;
}) {
  const [draft, setDraft] = useState<Partial<ApartmentRow> | null>(null);
  const rows = data.apartments.filter((a) => `${a.number} ${a.note}`.toLowerCase().includes(query.toLowerCase()));
  const saveRow = async (row: Partial<ApartmentRow>) => {
    await unwrap(window.realty.saveApartment({ ...row, complexId: data.id }));
    setDraft(null);
    reload();
  };
  return (
    <section className="space-y-3">
      <div className="flex gap-2">
        <TextInput placeholder="Номер квартиры" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button variant={mode === "table" ? "primary" : "soft"} onClick={() => setMode("table")}>Таблица</Button>
        <Button variant={mode === "cards" ? "primary" : "soft"} onClick={() => setMode("cards")}>Карточки</Button>
        <Button onClick={() => setDraft({ status: "unknown", priceCurrency: data.priceCurrency })}>Добавить</Button>
        {selected.length > 0 && (
          <Select defaultValue="" onChange={async (e) => {
            if (!e.target.value) return;
            if (!confirm(`Изменить статус у ${selected.length} квартир?`)) return;
            await unwrap(window.realty.bulkStatus(selected, e.target.value));
            setSelected([]);
            reload();
          }}>
            <option value="">Статус выбранных</option>
            {Object.entries(statusText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        )}
      </div>
      {draft && <ApartmentForm initial={draft} onSave={saveRow} onCancel={() => setDraft(null)} />}
      {rows.length === 0 && <Empty>Квартир, подходящих под поиск, нет.</Empty>}
      {mode === "table" ? (
        <table className="w-full text-sm">
          <thead className="text-left text-muted"><tr><th></th><th>№</th><th>Корпус</th><th>Подъезд</th><th>Комн.</th><th>м²</th><th>Этаж</th><th>м² цена</th><th>Стоимость</th><th>Статус</th><th></th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td><input type="checkbox" checked={selected.includes(row.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} /></td>
                <td><input className="w-16 bg-transparent" defaultValue={row.number} onBlur={(e) => saveRow({ ...row, number: e.target.value })} /></td>
                <td className="text-muted">{data.buildings.find((b) => b.id === row.buildingId)?.name || "—"}</td>
                <td><input className="w-16 bg-transparent" defaultValue={row.entrance} onBlur={(e) => saveRow({ ...row, entrance: e.target.value })} /></td>
                <td><input className="w-14 bg-transparent" defaultValue={row.rooms ?? ""} onBlur={(e) => saveRow({ ...row, rooms: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                <td><input className="w-16 bg-transparent" defaultValue={row.area ?? ""} onBlur={(e) => saveRow({ ...row, area: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                <td><input className="w-14 bg-transparent" defaultValue={row.floor ?? ""} onBlur={(e) => saveRow({ ...row, floor: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                <td><input className="w-24 bg-transparent" defaultValue={row.pricePerM2 ?? ""} onBlur={(e) => saveRow({ ...row, pricePerM2: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                <td>{row.totalPrice != null ? money(row.totalPrice, row.priceCurrency) : row.area && row.pricePerM2 ? money(Math.round(row.area * row.pricePerM2), row.priceCurrency) : "—"}</td>
                <td>
                  <select className="bg-transparent" value={row.status} onChange={(e) => saveRow({ ...row, status: e.target.value })}>
                    {Object.entries(statusText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </td>
                <td><button className="text-danger" onClick={async () => { if (!confirm("Удалить квартиру?")) return; await unwrap(window.realty.deleteApartment(row.id)); reload(); }}>Удалить</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {rows.map((row) => (
            <button key={row.id} className="rounded-3xl border border-line bg-card p-4 text-left" onClick={() => setDraft(row)}>
              <div className="font-semibold">№ {row.number || "без номера"}</div>
              <div className="text-sm text-muted">{row.rooms ?? "?"} комн. · {row.area ?? "?"} м² · этаж {row.floor ?? "—"}</div>
              <div className="text-sm">{statusText[row.status]}</div>
              <div className="text-sm">{row.pricePerM2 ? `${money(row.pricePerM2, row.priceCurrency)} / м²` : "цена м² не указана"}</div>
              {row.note && <div className="mt-1 text-xs text-muted">{row.note}</div>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function ApartmentForm({ initial, onSave, onCancel }: { initial: Partial<ApartmentRow>; onSave: (row: Partial<ApartmentRow>) => void; onCancel: () => void }) {
  const [row, setRow] = useState(initial);
  return (
    <div className="grid grid-cols-4 gap-2 rounded-3xl border border-line p-3">
      <TextInput placeholder="Номер" value={row.number ?? ""} onChange={(e) => setRow({ ...row, number: e.target.value })} />
      <TextInput placeholder="Подъезд" value={row.entrance ?? ""} onChange={(e) => setRow({ ...row, entrance: e.target.value })} />
      <TextInput placeholder="Комнаты" value={row.rooms ?? ""} onChange={(e) => setRow({ ...row, rooms: e.target.value === "" ? null : Number(e.target.value) })} />
      <TextInput placeholder="Площадь" value={row.area ?? ""} onChange={(e) => setRow({ ...row, area: e.target.value === "" ? null : Number(e.target.value) })} />
      <TextInput placeholder="Этаж" value={row.floor ?? ""} onChange={(e) => setRow({ ...row, floor: e.target.value === "" ? null : Number(e.target.value) })} />
      <TextInput placeholder="Цена м²" value={row.pricePerM2 ?? ""} onChange={(e) => setRow({ ...row, pricePerM2: e.target.value === "" ? null : Number(e.target.value) })} />
      <TextInput placeholder="Полная стоимость" value={row.totalPrice ?? ""} onChange={(e) => setRow({ ...row, totalPrice: e.target.value === "" ? null : Number(e.target.value) })} />
      <Select value={row.status || "unknown"} onChange={(e) => setRow({ ...row, status: e.target.value })}>
        {Object.entries(statusText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </Select>
      <div className="col-span-4"><TextInput placeholder="Примечание" value={row.note ?? ""} onChange={(e) => setRow({ ...row, note: e.target.value })} /></div>
      <Button onClick={() => onSave(row)}>Сохранить</Button>
      <Button variant="ghost" onClick={onCancel}>Отмена</Button>
    </div>
  );
}

function Programs({ data, reload }: { data: ComplexDetails; reload: () => void }) {
  const [draft, setDraft] = useState<Partial<ProgramRow> | null>(null);
  return (
    <section className="space-y-3">
      <Button onClick={() => setDraft({ name: "", markupType: "unknown", markupBasis: "unspecified", currency: data.priceCurrency, paymentFrequency: "monthly", complexId: data.id })}>Добавить программу</Button>
      {draft && <ProgramForm initial={draft} onCancel={() => setDraft(null)} onSave={async (row) => { await unwrap(window.realty.saveProgram(row)); setDraft(null); reload(); }} />}
      {data.programs.length === 0 && <Empty>Программ рассрочки нет.</Empty>}
      <div className="grid grid-cols-2 gap-3">
        {data.programs.map((program) => (
          <article key={program.id} className="space-y-1 rounded-3xl border border-line bg-card p-4 text-sm">
            <div className="font-semibold">{program.name}</div>
            <div>Взнос: {program.downPaymentPercent == null ? "не указан" : `${program.downPaymentPercent}%`} {program.allowZeroDown ? "· возможен 0%" : ""}</div>
            <div>Срок: {program.termMonths == null ? "не указан" : `${program.termMonths} мес.`}</div>
            <div>{markupText[program.markupType] || program.markupType}{program.markupPercent ? ` ${program.markupPercent}%` : ""} · {basisText[program.markupBasis] || program.markupBasis}</div>
            {program.pricePerM2Override && <div>Цена м² для этой программы: {money(program.pricePerM2Override, program.currency)}</div>}
            {program.specialTerms && <div>{program.specialTerms}</div>}
            {program.comment && <div className="text-muted">{program.comment}</div>}
            <div className="text-xs text-muted">{program.validFrom || "начало не задано"} — {program.validTo || "окончание не задано"}</div>
            <div className="flex gap-2 pt-2">
              <button className="text-accent-strong" onClick={() => setDraft(program)}>Изменить</button>
              <button className="text-danger" onClick={async () => { if (!confirm("Удалить программу?")) return; await unwrap(window.realty.deleteProgram(program.id)); reload(); }}>Удалить</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function ProgramForm({ initial, onSave, onCancel }: { initial: Partial<ProgramRow>; onSave: (row: Partial<ProgramRow>) => void; onCancel: () => void }) {
  const [row, setRow] = useState(initial);
  const set = (patch: Partial<ProgramRow>) => setRow({ ...row, ...patch });
  return (
    <div className="grid grid-cols-2 gap-3 rounded-3xl border border-line p-4">
      <Field label="Название"><TextInput value={row.name ?? ""} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Взнос, %"><TextInput value={row.downPaymentPercent ?? ""} onChange={(e) => set({ downPaymentPercent: e.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!row.allowZeroDown} onChange={(e) => set({ allowZeroDown: e.target.checked ? 1 : 0 })} />Можно без первоначального взноса</label>
      <Field label="Срок, месяцев"><TextInput value={row.termMonths ?? ""} onChange={(e) => set({ termMonths: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
      <Field label="Тип удорожания">
        <Select value={row.markupType || "unknown"} onChange={(e) => set({ markupType: e.target.value })}>
          {Object.entries(markupText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
      </Field>
      <Field label="База процента">
        <Select value={row.markupBasis || "unspecified"} onChange={(e) => set({ markupBasis: e.target.value })}>
          {Object.entries(basisText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
      </Field>
      <Field label="Процент удорожания"><TextInput value={row.markupPercent ?? ""} onChange={(e) => set({ markupPercent: e.target.value })} /></Field>
      <Field label="Периодичность"><Select value={row.paymentFrequency || "monthly"} onChange={(e) => set({ paymentFrequency: e.target.value })}><option value="monthly">Ежемесячно</option><option value="custom">Нестандартный график</option><option value="every_4_months">Каждые 4 месяца</option><option value="every_6_months">Каждые 6 месяцев</option></Select></Field>
      <Field label="Цена м² именно для этой программы"><TextInput value={row.pricePerM2Override ?? ""} onChange={(e) => set({ pricePerM2Override: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
      <Field label="Валюта"><Select value={row.currency || "AMD"} onChange={(e) => set({ currency: e.target.value })}><option value="AMD">AMD</option><option value="USD">USD</option></Select></Field>
      <Field label="Начало"><TextInput type="date" value={row.validFrom ?? ""} onChange={(e) => set({ validFrom: e.target.value })} /></Field>
      <Field label="Окончание"><TextInput type="date" value={row.validTo ?? ""} onChange={(e) => set({ validTo: e.target.value })} /></Field>
      <div className="col-span-2"><Field label="Особые условия"><Area value={row.specialTerms ?? ""} onChange={(e) => set({ specialTerms: e.target.value })} /></Field></div>
      <div className="col-span-2"><Field label="Комментарий"><Area value={row.comment ?? ""} onChange={(e) => set({ comment: e.target.value })} /></Field></div>
      <Button onClick={() => onSave(row)}>Сохранить программу</Button>
      <Button variant="ghost" onClick={onCancel}>Отмена</Button>
    </div>
  );
}

function SourceBox({ complexId, sources, onDone, reload }: { complexId: string; sources: ComplexDetails["sources"]; onDone: (v: { runId: string; message: string; diff: { field: string; label: string; before: string; after: string }[] }) => void; reload: () => void }) {
  const [url, setUrl] = useState("");
  const [adapter, setAdapter] = useState("generic-http");
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <TextInput placeholder="Ссылка на страницу застройщика" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Select value={adapter} onChange={(e) => setAdapter(e.target.value)}>
          <option value="generic-http">Обычная страница</option>
          <option value="playwright">Страница на JavaScript</option>
        </Select>
        <Button onClick={async () => {
          try {
            await unwrap(window.realty.addSource(complexId, url, adapter));
            setUrl("");
            reload();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Ошибка");
          }
        }}>Добавить источник</Button>
      </div>
      {error && <div className="text-sm text-danger">{error}</div>}
      {sources.map((source) => (
        <div key={source.id} className="rounded-2xl border border-line px-3 py-2 text-sm">
          <div className="truncate">{source.url}</div>
          <div className="text-muted">{source.adapterId} · {source.lastCheckedAt ? new Date(source.lastCheckedAt).toLocaleString("ru-RU") : "ещё не проверялся"} · {source.lastStatus || "нет результата"} {source.lastError || ""}</div>
          <div className="mt-1 flex gap-2">
            <button className="text-accent-strong" onClick={async () => onDone(await unwrap(window.realty.scrape(source.id)))}>Обновить данные</button>
            <button className="text-danger" onClick={async () => { await unwrap(window.realty.deleteSource(source.id)); reload(); }}>Убрать</button>
          </div>
        </div>
      ))}
      {sources.length === 0 && <p className="text-sm text-muted">Источник не обязателен. Пока ссылка не добавлена, карточка живёт на ручных данных.</p>}
    </div>
  );
}
