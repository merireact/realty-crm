import { useEffect, useState } from "react";
import type { MatchHit } from "@shared/match/match";
import {
  checkAnswer,
  generateQuestion,
  type QuizMode,
  type QuizQuestion,
  type TrainingComplex,
  type TrainingProgram,
} from "@shared/training/quiz";
import { Banknote, Building2, CalendarDays, Check, GraduationCap, ImageIcon, MapPin, Percent, RefreshCw, UserRound, X } from "lucide-react";
import { unwrap } from "../lib/format";
import { Button, Notice } from "../components/ui";

const modes: { id: QuizMode; label: string; hint: string; icon: typeof MapPin }[] = [
  { id: "district", label: "Район", hint: "В каком районе этот ЖК", icon: MapPin },
  { id: "photo", label: "Фото", hint: "Узнать ЖК по картинке", icon: ImageIcon },
  { id: "delivery", label: "Сдача", hint: "Когда сдаётся ЖК", icon: CalendarDays },
  { id: "price", label: "Цена м²", hint: "Цена за квадратный метр", icon: Banknote },
  { id: "installment", label: "Рассрочка", hint: "Взнос, срок и удорожание", icon: Percent },
  { id: "client", label: "Клиент", hint: "Взнос и срок сдачи", icon: UserRound },
];

const emptyMatchFilters = {
  districtIds: [] as string[],
  budgetMin: null as number | null,
  budgetMax: null as number | null,
  budgetCurrency: "AMD" as const,
  rooms: [] as number[],
  areaMin: null as number | null,
  areaMax: null as number | null,
  floorMin: null as number | null,
  floorMax: null as number | null,
  payment: "any" as const,
  maxDownPaymentPercent: null as number | null,
  minTermMonths: null as number | null,
  maxMonthlyPayment: null as number | null,
  maxMarkupPercent: null as number | null,
  deliveryYearMax: null as number | null,
  stages: [] as string[],
  statuses: ["available", "reserved", "unknown"] as ("available" | "reserved" | "unknown")[],
  developerIds: [] as string[],
  usdToAmd: null as number | null,
};

function toPrograms(hit: MatchHit | undefined): TrainingProgram[] {
  if (!hit) return [];
  return hit.unit.programs.map((program) => ({
    name: program.name,
    downPaymentPercent: program.downPaymentPercent,
    allowZeroDown: Boolean(program.allowZeroDown),
    termMonths: program.termMonths,
    markupType: program.markupType,
    markupPercent: program.markupPercent,
    pricePerM2Override: program.pricePerM2Override,
    currency: program.currency,
    slices: program.slices,
    comment: program.comment,
    specialTerms: program.specialTerms,
  }));
}

function buildCatalog(list: ComplexCard[], hits: MatchHit[]): TrainingComplex[] {
  const byComplex = new Map<string, MatchHit[]>();
  for (const hit of hits) {
    const bucket = byComplex.get(hit.unit.complexId) ?? [];
    bucket.push(hit);
    byComplex.set(hit.unit.complexId, bucket);
  }

  return list.map((row) => {
    const units = byComplex.get(row.id) ?? [];
    const prices = units
      .map((hit) => hit.unit.totalPrice)
      .filter((value): value is number => value != null && Number.isFinite(value));
    return {
      id: row.id,
      name: row.name,
      districtId: row.districtId,
      districtName: row.districtName,
      primaryPhotoId: row.primaryPhotoId,
      photoIds: row.photoIds,
      deliveryLabel: row.deliveryLabel,
      deliveryYearFrom: row.deliveryYearFrom,
      deliveryYearTo: row.deliveryYearTo,
      pricePerM2Min: row.pricePerM2Min,
      pricePerM2Max: row.pricePerM2Max,
      areaMin: row.areaMin,
      minApartmentPrice: prices.length ? Math.min(...prices) : null,
      priceCurrency: row.priceCurrency === "USD" ? "USD" : "AMD",
      programs: toPrograms(units[0]),
    };
  });
}

/** Main photo plus a thumbnail strip with every other photo of the complex. */
function QuizPhotos({ photoIds }: { photoIds: string[] }) {
  const [index, setIndex] = useState(0);
  const activeId = photoIds[index] ?? photoIds[0];
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-2xl bg-soft">
        <img src={`media://photo/${activeId}`} alt="" className="max-h-[360px] w-full object-cover" />
      </div>
      {photoIds.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photoIds.map((id, i) => (
            <button
              key={id}
              type="button"
              onClick={() => setIndex(i)}
              className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition ${i === index ? "border-accent" : "border-transparent opacity-70 hover:opacity-100"}`}
            >
              <img src={`media://photo/${id}`} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {photoIds.length > 1 && <div className="text-xs text-muted">Фото {index + 1} из {photoIds.length}</div>}
    </div>
  );
}

export function TrainingPage() {
  const [mode, setMode] = useState<QuizMode>("district");
  const [catalog, setCatalog] = useState<TrainingComplex[]>([]);
  const [usdToAmd, setUsdToAmd] = useState<number | null>(null);
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [emptyHint, setEmptyHint] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [list, settings, hits] = await Promise.all([
        unwrap(window.realty.complexes()),
        unwrap(window.realty.settings()),
        unwrap(window.realty.match(emptyMatchFilters, "price")),
      ]);
      const rate = Number(settings.usd_to_amd || "");
      setUsdToAmd(Number.isFinite(rate) && rate > 0 ? rate : null);
      setCatalog(buildCatalog(list, hits));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить каталог");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const nextQuestion = (nextMode = mode, items = catalog, rate = usdToAmd) => {
    const q = generateQuestion(nextMode, items, Math.random, rate);
    setQuestion(q);
    setPicked(null);
    if (!q) {
      if (nextMode === "photo") setEmptyHint("Нужны фото хотя бы у двух ЖК — загрузите их в редакторе карточки.");
      else if (nextMode === "delivery") setEmptyHint("Нужны разные даты сдачи хотя бы у двух ЖК.");
      else if (nextMode === "price") setEmptyHint("Нужны разные цены за м² хотя бы у двух ЖК.");
      else if (nextMode === "installment") setEmptyHint("Нужны разные схемы рассрочки хотя бы у двух ЖК.");
      else if (nextMode === "client") setEmptyHint("Не хватает данных по взносам и срокам сдачи, чтобы собрать кейс.");
      else setEmptyHint("В каталоге слишком мало ЖК или районов для этого режима.");
    } else {
      setEmptyHint("");
    }
  };

  useEffect(() => {
    if (loading || error) return;
    const q = generateQuestion(mode, catalog, Math.random, usdToAmd);
    setQuestion(q);
    setPicked(null);
    if (!q) {
      if (mode === "photo") setEmptyHint("Нужны фото хотя бы у двух ЖК — загрузите их в редакторе карточки.");
      else if (mode === "delivery") setEmptyHint("Нужны разные даты сдачи хотя бы у двух ЖК.");
      else if (mode === "price") setEmptyHint("Нужны разные цены за м² хотя бы у двух ЖК.");
      else if (mode === "installment") setEmptyHint("Нужны разные схемы рассрочки хотя бы у двух ЖК.");
      else if (mode === "client") setEmptyHint("Не хватает данных по взносам и срокам сдачи, чтобы собрать кейс.");
      else setEmptyHint("В каталоге слишком мало ЖК или районов для этого режима.");
    } else {
      setEmptyHint("");
    }
  }, [mode, catalog, usdToAmd, loading, error]);

  const answer = (choiceId: string) => {
    if (!question || picked) return;
    setPicked(choiceId);
    setTotal((n) => n + 1);
    if (checkAnswer(question, choiceId)) setCorrect((n) => n + 1);
  };

  const resetScore = () => {
    setCorrect(0);
    setTotal(0);
    nextQuestion();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <GraduationCap size={28} /> Обучалка
          </h1>
          <p className="mt-1 text-muted">Районы, фото, сроки сдачи, цена м², рассрочки и кейсы клиента из вашего каталога.</p>
        </div>
        <div className="rounded-2xl bg-soft px-4 py-2 text-sm">
          Счёт: <span className="font-semibold text-accent-strong">{correct}</span>
          <span className="text-muted"> / {total}</span>
          {total > 0 && <span className="ml-2 text-muted">({Math.round((correct / total) * 100)}%)</span>}
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {modes.map((item) => {
          const Icon = item.icon;
          const on = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`flex min-w-[140px] flex-1 flex-col gap-0.5 rounded-2xl px-4 py-3 text-left transition ${on ? "bg-accent text-white" : "bg-soft hover:opacity-90"}`}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icon size={16} /> {item.label}
              </span>
              <span className={`text-xs ${on ? "text-white/80" : "text-muted"}`}>{item.hint}</span>
            </button>
          );
        })}
      </div>

      {error && <p className="text-danger">{error}</p>}
      {loading && <p className="text-muted">Загружаю каталог…</p>}

      {!loading && !error && (
        <section className="space-y-4 rounded-3xl border border-line bg-card p-6">
          {emptyHint && (
            <div className="space-y-3">
              <Notice>{emptyHint}</Notice>
              <Button variant="soft" onClick={() => nextQuestion()}>
                <RefreshCw size={15} /> Попробовать снова
              </Button>
            </div>
          )}

          {question && (
            <>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wide text-muted">
                  {question.kind === "district" && "Район"}
                  {question.kind === "photo" && "Фото"}
                  {question.kind === "delivery" && "Срок сдачи"}
                  {question.kind === "price" && "Цена за м²"}
                  {question.kind === "installment" && "Рассрочка"}
                  {question.kind === "client" && "Кейс клиента"}
                </div>
                <h2 className="text-xl font-semibold leading-snug">{question.prompt}</h2>
                {(question.kind === "district" ||
                  question.kind === "delivery" ||
                  question.kind === "price" ||
                  question.kind === "installment") && (
                  <div className="flex items-center gap-2 text-sm text-muted">
                    <Building2 size={14} /> {question.complexName}
                  </div>
                )}
              </div>

              {question.kind === "photo" && <QuizPhotos key={question.id} photoIds={question.photoIds} />}

              {question.kind === "client" && (
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-2xl bg-soft px-3 py-2">
                    <div className="text-xs text-muted">Первоначалка до</div>
                    <div className="font-medium">{new Intl.NumberFormat("ru-RU").format(question.brief.maxDownPaymentAmd)} ֏</div>
                  </div>
                  <div className="rounded-2xl bg-soft px-3 py-2">
                    <div className="text-xs text-muted">Сдача не позже</div>
                    <div className="font-medium">{question.brief.deliveryYearMax}</div>
                  </div>
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                {question.choices.map((choice) => {
                  const selected = picked === choice.id;
                  const isCorrect = choice.id === question.correctChoiceId;
                  const revealed = Boolean(picked);
                  let style = "border-line bg-card hover:border-accent/40 hover:bg-soft";
                  if (revealed && isCorrect) style = "border-ok/40 bg-soft text-ok";
                  else if (revealed && selected && !isCorrect) style = "border-danger/40 bg-soft text-danger";
                  else if (revealed) style = "border-line bg-card opacity-60";

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={Boolean(picked)}
                      onClick={() => answer(choice.id)}
                      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition ${style}`}
                    >
                      <span>{choice.label}</span>
                      {revealed && isCorrect && <Check size={16} />}
                      {revealed && selected && !isCorrect && <X size={16} />}
                    </button>
                  );
                })}
              </div>

              {picked && (
                <div className="space-y-3">
                  <Notice tone={checkAnswer(question, picked) ? "ok" : "warn"}>
                    {checkAnswer(question, picked) ? "Верно. " : "Неверно. "}
                    {question.explanation}
                  </Notice>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => nextQuestion()}>
                      <RefreshCw size={15} /> Следующий вопрос
                    </Button>
                    <Button variant="ghost" onClick={resetScore}>
                      Сбросить счёт
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
