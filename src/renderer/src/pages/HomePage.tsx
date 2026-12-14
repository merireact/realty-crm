import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Building2,
  Calculator,
  ClipboardList,
  Clock3,
  History,
  KeyRound,
  MapPinned,
  Pencil,
  Plus,
  SlidersHorizontal,
  Tag,
  UserRound,
  WalletCards,
} from "lucide-react";
import { unwrap } from "../lib/format";
import { Button } from "../components/ui";

const queueLabel: Record<string, string> = {
  incomplete: "Почти пустая карточка",
  partial: "Частично заполнено",
  no_apartments: "Нет квартир",
  no_programs: "Нет рассрочки",
  stale: "Давно не проверялось",
};

export function HomePage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    unwrap(window.realty.dashboard()).then(setData).catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="text-danger">{error}</p>;
  if (!data) return <p className="text-muted">Загрузка…</p>;

  const stats = [
    { label: "Жилые комплексы", value: data.complexes, icon: <Building2 size={18} />, onClick: () => navigate("/editor") },
    { label: "Свободные квартиры", value: data.available, icon: <KeyRound size={18} />, onClick: () => navigate("/editor") },
    { label: "Застройщики", value: data.developers, icon: <WalletCards size={18} /> },
    { label: "Программы рассрочки", value: data.programs, icon: <Calculator size={18} />, onClick: () => navigate("/calculator") },
    { label: "Районы с проектами", value: data.districts, icon: <MapPinned size={18} /> },
  ];

  const readiness = [
    { label: "ЖК с квартирами в подборе", value: data.readiness.withInventory },
    { label: "Только цена м², без квартир", value: data.readiness.complexStub },
    { label: "Есть цена, нет рассрочки", value: data.readiness.pricedNoPrograms },
    { label: "Квартиры со статусом «неизвестно»", value: `${data.readiness.unknownStatusPercent}%` },
  ];

  const topFill = data.fillQueue[0];

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Сегодня</h1>
          <p className="mt-1 text-muted">Что мешает подбору и что дозаполнить в первую очередь.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate("/match")}><UserRound size={15} /> Новый бриф</Button>
          <Button variant="soft" onClick={() => topFill && navigate(`/complexes/${topFill.id}/edit`)} disabled={!topFill}>
            <ClipboardList size={15} /> Дозаполнить топ
          </Button>
          <Button variant="soft" onClick={() => data.stale[0] && navigate(`/complexes/${data.stale[0].id}/edit`)} disabled={!data.stale.length}>
            <Clock3 size={15} /> Просроченные
          </Button>
          <Button variant="ghost" onClick={() => navigate("/editor")}><Plus size={15} /> Добавить ЖК</Button>
          <Button variant="ghost" onClick={() => navigate("/calculator")}><Calculator size={15} /> Калькулятор</Button>
        </div>
      </header>

      <section className="grid grid-cols-5 gap-3">
        {stats.map((item) => (
          <button
            key={item.label}
            type="button"
            className={`rounded-3xl border border-line bg-card px-4 py-4 text-left shadow-card ${item.onClick ? "hover:bg-soft" : ""}`}
            onClick={item.onClick}
          >
            <div className="mb-3 inline-flex rounded-2xl bg-soft p-2 text-accent-strong">{item.icon}</div>
            <div className="text-2xl font-semibold">{item.value}</div>
            <div className="mt-1 text-sm text-muted">{item.label}</div>
          </button>
        ))}
      </section>

      <section className="rounded-3xl border border-line bg-card p-4 shadow-card">
        <h2 className="mb-3 flex items-center gap-2 px-3 text-sm font-semibold">
          <span className="text-accent-strong"><SlidersHorizontal size={16} /></span>
          Готовность к подбору
        </h2>
        <div className="grid grid-cols-4 gap-3">
          {readiness.map((item) => (
            <div key={item.label} className="rounded-2xl bg-soft px-4 py-3">
              <div className="text-2xl font-semibold">{item.value}</div>
              <div className="mt-1 text-sm text-muted">{item.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-6">
        <Panel title="Очередь дозаполнения" icon={<AlertTriangle size={16} />}>
          {data.fillQueue.length === 0 && <p className="px-3 text-sm text-muted">Очередь пуста — карточки готовы к подбору.</p>}
          {data.fillQueue.map((item) => (
            <button
              key={item.id}
              className="flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-2 text-left hover:bg-soft"
              onClick={() => navigate(`/complexes/${item.id}/edit`)}
            >
              <span>
                <span className="font-medium">{item.name}</span>
                <span className="ml-2 text-sm text-muted">{item.developerName} · {item.districtName}</span>
                <div className="mt-0.5 text-xs text-muted">{queueLabel[item.queueKind] || item.queueKind}: {item.missingSummary}</div>
              </span>
              <span className="shrink-0 text-xs text-muted">{item.percent}%</span>
            </button>
          ))}
        </Panel>

        <Panel title="Недавние брифы клиентов" icon={<UserRound size={16} />}>
          {data.briefs.length === 0 && (
            <p className="px-3 text-sm text-muted">
              Пока нет сохранённых брифов.{" "}
              <button className="text-accent-strong" onClick={() => navigate("/match")}>Открыть подбор</button>
            </p>
          )}
          {data.briefs.map((brief) => (
            <button
              key={brief.id}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left hover:bg-soft"
              onClick={() => navigate(`/match?brief=${brief.id}`)}
            >
              <span>
                {brief.name}
                {brief.phone && <span className="ml-2 text-sm text-muted">{brief.phone}</span>}
              </span>
              <span className="text-xs text-muted">{new Date(brief.updatedAt).toLocaleDateString("ru-RU")}</span>
            </button>
          ))}
        </Panel>

        <Panel title="Последние обновлённые ЖК" icon={<History size={16} />}>
          {data.recent.map((item) => (
            <button key={item.id} className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left hover:bg-soft" onClick={() => navigate(`/complexes/${item.id}`)}>
              <span>{item.name}<span className="ml-2 text-sm text-muted">{item.districtName}</span></span>
              <span className="text-xs text-muted">{new Date(item.updatedAt).toLocaleDateString("ru-RU")}</span>
            </button>
          ))}
        </Panel>

        <Panel title="Последние изменения цен" icon={<Tag size={16} />}>
          {data.prices.length === 0 && <p className="px-3 text-sm text-muted">Пока нет изменений цен. История появится после первой правки.</p>}
          {data.prices.map((item) => (
            <div key={item.id} className="px-3 py-2 text-sm">
              <div>{item.complexName ? <span className="font-medium">{item.complexName}</span> : null}{item.complexName ? " · " : ""}{item.field}</div>
              <div className="text-muted">{item.oldValue || "—"} → {item.newValue || "—"} · {new Date(item.changedAt).toLocaleString("ru-RU")}</div>
            </div>
          ))}
        </Panel>

        <Panel title="Частично заполненные" icon={<Pencil size={16} />}>
          {data.partial.length === 0 && <p className="px-3 text-sm text-muted">Нет карточек со статусом partial.</p>}
          {data.partial.map((item) => (
            <button key={item.id} className="block w-full rounded-2xl px-3 py-2 text-left text-sm hover:bg-soft" onClick={() => navigate(`/complexes/${item.id}/edit`)}>
              {item.name} <span className="text-muted">{item.developerName} · {item.districtName}</span>
            </button>
          ))}
        </Panel>

        <Panel title="Давно не проверялись" icon={<Clock3 size={16} />}>
          {data.stale.length === 0 && <p className="px-3 text-sm text-muted">Нет карточек старше 45 дней.</p>}
          {data.stale.map((item) => (
            <button key={item.id} className="block w-full rounded-2xl px-3 py-2 text-left text-sm hover:bg-soft" onClick={() => navigate(`/complexes/${item.id}/edit`)}>{item.name}</button>
          ))}
        </Panel>
      </section>
      <p className="text-xs text-muted">Свободными считаются только квартиры со статусом «Свободна». Неизвестный статус в эту цифру не входит. Очередь ведёт в редактор карточки.</p>
    </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-card p-4 shadow-card">
      <h2 className="mb-2 flex items-center gap-2 px-3 text-sm font-semibold">
        <span className="text-accent-strong">{icon}</span>
        {title}
      </h2>
      <div className="space-y-1">{children}</div>
    </section>
  );
}
