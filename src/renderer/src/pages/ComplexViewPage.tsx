import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Building2, Globe, MapPin, Pencil, Phone, SlidersHorizontal } from "lucide-react";
import { areaRange, cardFacts, floors, markupText, ppm, stageText, streetAddress, unwrap } from "../lib/format";
import { Button } from "../components/ui";

const frequencyText: Record<string, string> = {
  monthly: "ежемесячно",
  custom: "нестандартный график",
  every_4_months: "каждые 4 месяца",
  every_6_months: "каждые 6 месяцев",
};

export function ComplexViewPage() {
  const { id = "" } = useParams();
  const [data, setData] = useState<ComplexDetails | null>(null);
  const [error, setError] = useState("");
  const [photoId, setPhotoId] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    setData(null);
    setPhotoId(null);
    unwrap(window.realty.complex(id))
      .then((value) => {
        if (!value) {
          setError("Карточка не найдена.");
          return;
        }
        setData(value);
        const primary = value.photos.find((photo) => photo.isPrimary) ?? value.photos[0];
        setPhotoId(primary?.id ?? null);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <p className="text-danger">{error}</p>;
  if (!data) return <p className="text-muted">Загрузка…</p>;

  const photos = [...data.photos].sort((a, b) => a.sortOrder - b.sortOrder);
  const active = photos.find((photo) => photo.id === photoId) ?? photos[0];
  const address = streetAddress(data.address, data.districtName);
  const buildingCount = data.buildingsCount ?? (data.buildings.length || null);
  const floorLabel = floors(data.floorsMin, data.floorsMax);
  const parking = cardFacts(data.parkingNote);
  const extras = [
    data.infrastructureNote.trim() ? { label: "Инфраструктура", value: cardFacts(data.infrastructureNote) } : null,
    data.features.trim() ? { label: "Особенности", value: cardFacts(data.features) } : null,
  ].filter((row): row is { label: string; value: string } => Boolean(row?.value));
  const showBuildingNotes = data.buildings.some((building) => cardFacts(building.notes));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="text-sm text-muted hover:text-ink" onClick={() => navigate(-1)}>Назад</button>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => navigate(`/complexes/${data.id}/edit`)}><Pencil size={14} /> Редактировать</Button>
          <Button
            variant="soft"
            onClick={() => {
              const params = new URLSearchParams();
              params.set("district", data.districtId);
              if (data.pricePerM2Min != null) {
                const area = data.areaMin ?? 60;
                params.set("budgetMax", String(Math.round(data.pricePerM2Min * area * 1.15)));
                params.set("currency", data.priceCurrency === "USD" ? "USD" : "AMD");
              }
              navigate(`/match?${params.toString()}`);
            }}
          >
            <SlidersHorizontal size={14} /> Подобрать похожее
          </Button>
        </div>
      </div>

      <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.9fr)]">
        <div className="space-y-3">
          <div className="overflow-hidden rounded-[28px] border border-line bg-soft shadow-card">
            {active ? (
              <img src={`media://photo/${active.id}`} alt={data.name} className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 text-muted">
                <Building2 size={28} />
                <span className="text-sm">Фото ещё нет</span>
              </div>
            )}
          </div>
          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  className={`h-16 w-24 shrink-0 overflow-hidden rounded-2xl border ${photo.id === active?.id ? "border-accent" : "border-line"}`}
                  onClick={() => setPhotoId(photo.id)}
                >
                  <img src={`media://photo/${photo.id}`} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5 rounded-[28px] border border-line bg-card p-6 shadow-card">
          <div>
            <div className="text-xs uppercase tracking-[0.14em] text-muted">{data.districtName}</div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{data.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
              <Building2 size={14} /> {data.developerName}
            </p>
            <p className="mt-1 flex items-start gap-1.5 text-sm">
              <MapPin size={14} className="mt-0.5 shrink-0 text-accent-strong" />
              {address || "Адрес не указан"}
            </p>
          </div>

          <div>
            <div className="text-xs text-muted">Стоимость м²</div>
            <div className="text-2xl font-semibold">{ppm(data.pricePerM2Min, data.pricePerM2Max, data.priceCurrency)}</div>
          </div>

          <table className="w-full text-sm">
            <tbody>
              <Spec label="Этажей" value={floorLabel} />
              <Spec label="Корпусов" value={buildingCount == null ? "—" : String(buildingCount)} />
              <Spec label="Сдача" value={data.deliveryLabel.trim()} />
              <Spec label="Стадия" value={stageText[data.constructionStage] || ""} />
              <Spec label="Площади" value={areaRange(data.areaMin, data.areaMax)} />
              <Spec label="Свободно квартир" value={String(data.availableCount)} />
            </tbody>
          </table>

          {(data.developerPhone || data.website) && (
            <div className="space-y-1 border-t border-line pt-4 text-sm">
              {data.developerPhone && (
                <div className="flex items-center gap-2"><Phone size={14} className="text-accent-strong" /> {data.developerPhone}</div>
              )}
              {data.website && (
                <a className="flex items-center gap-2 text-accent-strong" href={data.website} target="_blank" rel="noreferrer">
                  <Globe size={14} /> Сайт проекта
                </a>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-[28px] border border-line bg-card p-6 shadow-card">
        <h2 className="text-lg font-semibold">Рассрочка</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="py-2 pr-3 font-medium">Схема</th>
                <th className="py-2 pr-3 font-medium">Взнос</th>
                <th className="py-2 pr-3 font-medium">Срок</th>
                <th className="py-2 pr-3 font-medium">Удорожание</th>
                <th className="py-2 font-medium">Условие</th>
              </tr>
            </thead>
            <tbody>
              {data.programs.length === 0 && (
                <tr>
                  <td className="py-3 text-muted" colSpan={5}>—</td>
                </tr>
              )}
              {data.programs.map((program) => {
                const condition = cardFacts([program.specialTerms, program.comment].filter(Boolean).join(". "));
                return (
                  <tr key={program.id} className="border-b border-line align-top last:border-0">
                    <td className="py-2.5 pr-3 font-medium">{schemeName(program.name)}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{downText(program)}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{program.termMonths == null ? "—" : `${program.termMonths} мес.`}</td>
                    <td className="py-2.5 pr-3">{markupCell(program)}</td>
                    <td className="py-2.5 text-muted">{condition || scheduleText(program) || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {data.buildings.length > 0 && (
        <section className="rounded-[28px] border border-line bg-card p-6 shadow-card">
          <h2 className="text-lg font-semibold">Корпуса</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-medium">Корпус</th>
                  <th className="py-2 pr-3 font-medium">Этажей</th>
                  <th className="py-2 pr-3 font-medium">Сдача</th>
                  {showBuildingNotes && <th className="py-2 font-medium">Уточнение</th>}
                </tr>
              </thead>
              <tbody>
                {data.buildings.map((building) => {
                  const note = cardFacts(building.notes);
                  return (
                    <tr key={building.id} className="border-b border-line align-top last:border-0">
                      <td className="py-2.5 pr-3 font-medium">{building.name}</td>
                      <td className="py-2.5 pr-3">{building.floors == null ? "—" : building.floors}</td>
                      <td className="py-2.5 pr-3">{building.deliveryLabel || "—"}</td>
                      {showBuildingNotes && <td className="py-2.5 text-muted">{note || "—"}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(parking || extras.length > 0 || data.contacts.length > 0) && (
        <section className="rounded-[28px] border border-line bg-card p-6 shadow-card">
          <table className="w-full text-left text-sm">
            <tbody>
              {parking && <Spec label="Паркинг" value={parking} />}
              {extras.map((row) => <Spec key={row.label} label={row.label} value={row.value} />)}
              {data.contacts.map((contact) => (
                <Spec
                  key={contact.id}
                  label={contact.role || contact.name || "Контакт"}
                  value={[contact.phone, cardFacts(contact.note)].filter(Boolean).join(" · ")}
                />
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <tr className="border-b border-line last:border-0">
      <th className="w-40 py-2 pr-3 align-top text-left text-xs font-medium text-muted">{label}</th>
      <td className="py-2">{value && value !== "—" ? value : "—"}</td>
    </tr>
  );
}

function schemeName(name: string) {
  return name.replace(/^(WSE|Dignisi|Segment|Презентация)\s*[:,]\s*/i, "").replace(/^(WSE|Dignisi|Segment)\s+/i, "");
}

function downText(program: ProgramRow) {
  if (program.downPaymentPercent != null && program.downPaymentPercent !== "") return `${program.downPaymentPercent}%`;
  if (program.allowZeroDown) return "0%";
  return "—";
}

function markupCell(program: ProgramRow) {
  if (program.markupType === "none") return "без удорожания";
  if (program.markupPercent) return `${program.markupPercent}%`;
  if (/без процент/i.test(`${program.comment} ${program.specialTerms}`)) return "без процентов";
  if (markupText[program.markupType] && program.markupType !== "unknown" && program.markupType !== "custom") {
    return markupText[program.markupType].toLowerCase();
  }
  return "—";
}

function scheduleText(program: ProgramRow) {
  const frequency = frequencyText[program.paymentFrequency];
  if (frequency && program.paymentFrequency !== "monthly" && program.paymentFrequency !== "custom") return frequency;
  if (!program.slicesJson) return "";
  try {
    const slices = JSON.parse(program.slicesJson) as { percent: string; offsetMonths: number }[];
    if (!Array.isArray(slices) || slices.length === 0) return "";
    const percents = slices.map((slice) => `${slice.percent}%`).join(" / ");
    const step = slices.length > 1 ? slices[1].offsetMonths - slices[0].offsetMonths : 0;
    return step > 0 ? `${percents}, каждые ${step} мес.` : percents;
  } catch {
    return "";
  }
}
