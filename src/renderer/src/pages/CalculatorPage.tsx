import { useEffect, useMemo, useState } from "react";
import { calculateInstallment, type MarkupBasis, type MarkupType } from "@shared/finance/calculator";
import { Banknote, Building2, CalendarDays, CircleDollarSign, Maximize2, Percent, TrendingUp, Wallet } from "lucide-react";
import { money, unwrap } from "../lib/format";
import { Field, Notice, Select, TextInput } from "../components/ui";

export function CalculatorPage() {
  const [pricePerM2, setPricePerM2] = useState("");
  const [area, setArea] = useState("");
  const [fullPrice, setFullPrice] = useState("");
  const [downMode, setDownMode] = useState<"percent" | "amount">("percent");
  const [down, setDown] = useState("20");
  const [term, setTerm] = useState("24");
  const [markupType, setMarkupType] = useState<MarkupType>("none");
  const [basis, setBasis] = useState<MarkupBasis>("balance");
  const [percent, setPercent] = useState("0");
  const [scheme, setScheme] = useState<"equal" | "custom">("equal");
  const [custom, setCustom] = useState("300000\n300000");
  const [currency, setCurrency] = useState<"AMD" | "USD">("AMD");
  const [complexes, setComplexes] = useState<ComplexCard[]>([]);
  const [complexId, setComplexId] = useState("");
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [programId, setProgramId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    unwrap(window.realty.complexes()).then(setComplexes).catch((e) => setError(e.message));
    unwrap(window.realty.settings()).then((settings) => {
      if (settings.display_currency === "USD" || settings.display_currency === "AMD") {
        setCurrency(settings.display_currency);
      }
    });
  }, []);

  useEffect(() => {
    if (!complexId) {
      setPrograms([]);
      setProgramId("");
      return;
    }
    unwrap(window.realty.complex(complexId))
      .then((details) => {
        if (!details) return;
        setPrograms(details.programs);
        if (details.pricePerM2Min != null) setPricePerM2(String(details.pricePerM2Min));
        if (details.areaMin != null) setArea(String(details.areaMin));
        setCurrency(details.priceCurrency === "USD" ? "USD" : "AMD");
        setProgramId("");
      })
      .catch((e) => setError(e.message));
  }, [complexId]);

  useEffect(() => {
    const program = programs.find((item) => item.id === programId);
    if (!program) return;
    if (program.downPaymentPercent != null) {
      setDownMode("percent");
      setDown(program.downPaymentPercent);
    }
    if (program.termMonths != null) setTerm(String(program.termMonths));
    setMarkupType((program.markupType as MarkupType) || "none");
    if (program.markupBasis && program.markupBasis !== "unspecified") setBasis(program.markupBasis as MarkupBasis);
    if (program.markupPercent != null) setPercent(program.markupPercent);
    setCurrency(program.currency === "USD" ? "USD" : "AMD");
    if (program.pricePerM2Override != null) setPricePerM2(String(program.pricePerM2Override));
    if (program.slicesJson) {
      try {
        const slices = JSON.parse(program.slicesJson) as { percent?: string; amount?: string }[];
        if (Array.isArray(slices) && slices.some((slice) => slice.amount)) {
          setScheme("custom");
          setCustom(slices.map((slice) => slice.amount || "").filter(Boolean).join("\n"));
        }
      } catch {
        /* keep current scheme */
      }
    } else {
      setScheme("equal");
    }
  }, [programId, programs]);

  const result = useMemo(() => calculateInstallment({
    pricePerM2,
    area,
    fullPrice: fullPrice || undefined,
    downPaymentMode: downMode,
    downPayment: down,
    termMonths: Number(term || 0),
    markupType,
    markupBasis: basis,
    markupPercent: percent,
    paymentScheme: scheme,
    currency,
    customPayments: scheme === "custom" ? custom.split("\n").filter(Boolean).map((amount) => ({ amount: amount.trim() })) : undefined,
  }), [pricePerM2, area, fullPrice, downMode, down, term, markupType, basis, percent, scheme, custom, currency]);

  const rows = [
    ["Стоимость квартиры", result.basePrice],
    ["Первоначальный взнос", result.downPaymentAmount],
    ["Взнос, %", result.downPaymentPercent],
    ["Остаток", result.balance],
    ["Ежемесячный платёж", result.monthlyPayment],
    ["Сумма выплат", result.totalPaid],
    ["Переплата", result.overpay],
    ["Итоговая стоимость", result.finalPrice],
  ];

  return (
    <div className="grid grid-cols-[380px_1fr] gap-8">
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold">Калькулятор</h1>
        <p className="text-sm text-muted">Можно считать вручную или подтянуть программу рассрочки из карточки ЖК.</p>
        {error && <Notice>{error}</Notice>}
        <Field label="ЖК из базы" icon={<Building2 size={14} />}>
          <Select value={complexId} onChange={(e) => setComplexId(e.target.value)}>
            <option value="">Без привязки к ЖК</option>
            {complexes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </Field>
        {complexId && (
          <Field label="Программа рассрочки" icon={<Percent size={14} />}>
            <Select value={programId} onChange={(e) => setProgramId(e.target.value)}>
              <option value="">Не выбрана</option>
              {programs.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Валюта" icon={<CircleDollarSign size={14} />}><Select value={currency} onChange={(e) => setCurrency(e.target.value as "AMD" | "USD")}><option value="AMD">AMD</option><option value="USD">USD</option></Select></Field>
        <Field label="Цена м²" icon={<Banknote size={14} />}><TextInput value={pricePerM2} onChange={(e) => setPricePerM2(e.target.value)} /></Field>
        <Field label="Площадь, м²" icon={<Maximize2 size={14} />}><TextInput value={area} onChange={(e) => setArea(e.target.value)} /></Field>
        <Field label="Или полная стоимость" icon={<Wallet size={14} />}><TextInput value={fullPrice} onChange={(e) => setFullPrice(e.target.value)} placeholder="Если заполнена, цена м² не используется" /></Field>
        <Field label="Взнос" icon={<Percent size={14} />}><Select value={downMode} onChange={(e) => setDownMode(e.target.value as "percent" | "amount")}><option value="percent">Процент</option><option value="amount">Сумма</option></Select></Field>
        <Field label={downMode === "percent" ? "Взнос, %" : "Взнос, сумма"} icon={<Wallet size={14} />}><TextInput value={down} onChange={(e) => setDown(e.target.value)} /></Field>
        <Field label="Срок, месяцев" icon={<CalendarDays size={14} />}><TextInput value={term} onChange={(e) => setTerm(e.target.value)} /></Field>
        <Field label="Тип удорожания" icon={<TrendingUp size={14} />}>
          <Select value={markupType} onChange={(e) => setMarkupType(e.target.value as MarkupType)}>
            <option value="none">Без удорожания</option>
            <option value="fixed">Фиксированное, один раз</option>
            <option value="monthly">Процент каждый месяц</option>
            <option value="yearly">Процент в год</option>
            <option value="unknown">Удорожание неизвестно</option>
          </Select>
        </Field>
        <Field label="К какой сумме применяется процент" icon={<Banknote size={14} />}>
          <Select value={basis} onChange={(e) => setBasis(e.target.value as MarkupBasis)}>
            <option value="base_price">Полная стоимость квартиры</option>
            <option value="balance">Остаток после взноса</option>
            <option value="declining_balance">Убывающий остаток долга</option>
          </Select>
        </Field>
        <Field label="Процент" icon={<Percent size={14} />}><TextInput value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
        <Field label="Схема платежей" icon={<CalendarDays size={14} />}>
          <Select value={scheme} onChange={(e) => setScheme(e.target.value as "equal" | "custom")}>
            <option value="equal">Равные платежи</option>
            <option value="custom">Индивидуальный график</option>
          </Select>
        </Field>
        {scheme === "custom" && <Field label="Суммы платежей, по одной в строке"><textarea className="min-h-28 w-full rounded-xl border border-line bg-card px-3 py-2" value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>}
      </div>
      <div className="space-y-4">
        {result.errors.map((item) => <Notice key={item}>{item}</Notice>)}
        {result.warnings.map((item) => <Notice key={item}>{item}</Notice>)}
        {result.explanation && <div className="rounded-3xl bg-soft px-5 py-4 text-sm leading-6">{result.explanation}</div>}
        <div className="grid grid-cols-2 gap-3">
          {rows.map(([label, value]) => (
            <div key={label} className="rounded-3xl border border-line bg-card px-4 py-3">
              <div className="text-xs text-muted">{label}</div>
              <div className="mt-1 text-xl font-semibold">{value == null ? "—" : label?.includes("%") ? `${value}%` : money(value, currency)}</div>
            </div>
          ))}
        </div>
        {result.schedule.length > 0 && (
          <table className="w-full text-sm">
            <thead className="text-left text-muted"><tr><th className="py-2">№</th><th>Дата</th><th>Сумма</th><th>Остаток платежей</th><th></th></tr></thead>
            <tbody>
              {result.schedule.map((row) => (
                <tr key={row.seq} className="border-t border-line">
                  <td className="py-2">{row.seq}</td>
                  <td>{row.date}</td>
                  <td>{money(row.amount, currency)}</td>
                  <td>{money(row.balanceAfter, currency)}</td>
                  <td className="text-muted">{row.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
