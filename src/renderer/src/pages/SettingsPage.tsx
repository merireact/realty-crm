import { useEffect, useState } from "react";
import { CircleDollarSign, Languages, Mail, Palette, Phone, User } from "lucide-react";
import { unwrap } from "../lib/format";
import { Button, Field, Notice, Select, TextInput } from "../components/ui";

export function SettingsPage() {
  const [form, setForm] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    unwrap(window.realty.settings()).then(setForm).catch((e) => setError(e.message));
  }, []);
  const set = (key: string, value: string) => {
    const next = { ...form, [key]: value };
    setForm(next);
    if (key === "theme") document.documentElement.dataset.theme = value;
    unwrap(window.realty.saveSettings({ [key]: value })).catch((e) => setError(e.message));
  };
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-semibold">Настройки</h1>
      {error && <Notice>{error}</Notice>}
      {message && <Notice tone="ok">{message}</Notice>}
      <section className="space-y-4 rounded-3xl border border-line bg-card p-5">
        <Field label="Цветовая тема" icon={<Palette size={14} />}>
          <Select value={form.theme || "pink"} onChange={(e) => set("theme", e.target.value)}>
            <option value="pink">Pink — пудровая</option>
            <option value="yellow">Yellow — пастельно-жёлтая</option>
            <option value="blue">Blue — пастельно-голубая</option>
          </Select>
        </Field>
        <Field label="Язык сообщений по умолчанию" icon={<Languages size={14} />}>
          <Select value={form.message_language || "ru"} onChange={(e) => set("message_language", e.target.value)}>
            <option value="ru">Русский</option>
            <option value="hy">Армянский</option>
            <option value="en">Английский</option>
          </Select>
        </Field>
        <Field label="Валюта отображения" icon={<CircleDollarSign size={14} />}>
          <Select value={form.display_currency || "AMD"} onChange={(e) => set("display_currency", e.target.value)}>
            <option value="AMD">AMD</option>
            <option value="USD">USD</option>
          </Select>
        </Field>
        <p className="text-sm text-muted">Суммы в драмах показываются целыми. Дробные драмы округляются до целого по правилу половины вверх. Курс не подставляется сам.</p>
        <Field label="Курс: сколько AMD за 1 USD"><TextInput value={form.usd_to_amd || ""} onChange={(e) => setForm({ ...form, usd_to_amd: e.target.value })} onBlur={() => set("usd_to_amd", form.usd_to_amd || "")} /></Field>
        <Field label="Источник курса"><TextInput value={form.rate_source || ""} placeholder="Например: ЦБ РА, вручную" onChange={(e) => setForm({ ...form, rate_source: e.target.value })} onBlur={() => set("rate_source", form.rate_source || "")} /></Field>
        {form.rate_updated_at && <p className="text-xs text-muted">Курс обновлён: {new Date(form.rate_updated_at).toLocaleString("ru-RU")}</p>}
      </section>
      <section className="space-y-4 rounded-3xl border border-line bg-card p-5">
        <h2 className="font-semibold">Контакты брокера</h2>
        <Field label="Имя" icon={<User size={14} />}><TextInput value={form.broker_name || ""} onChange={(e) => setForm({ ...form, broker_name: e.target.value })} onBlur={() => set("broker_name", form.broker_name || "")} /></Field>
        <Field label="Телефон" icon={<Phone size={14} />}><TextInput value={form.broker_phone || ""} onChange={(e) => setForm({ ...form, broker_phone: e.target.value })} onBlur={() => set("broker_phone", form.broker_phone || "")} /></Field>
        <Field label="Почта" icon={<Mail size={14} />}><TextInput value={form.broker_email || ""} onChange={(e) => setForm({ ...form, broker_email: e.target.value })} onBlur={() => set("broker_email", form.broker_email || "")} /></Field>
        <Field label="Агентство"><TextInput value={form.broker_agency || ""} onChange={(e) => setForm({ ...form, broker_agency: e.target.value })} onBlur={() => set("broker_agency", form.broker_agency || "")} /></Field>
        <Field label="Подпись в конце сообщения"><textarea className="min-h-20 w-full rounded-xl border border-line px-3 py-2" value={form.template_footer || ""} onChange={(e) => setForm({ ...form, template_footer: e.target.value })} onBlur={() => set("template_footer", form.template_footer || "")} /></Field>
      </section>
      <section className="space-y-3 rounded-3xl border border-line bg-card p-5">
        <h2 className="font-semibold">Резервная копия</h2>
        <p className="text-sm text-muted">Архив .realtybackup содержит базу SQLite и фотографии. Перед восстановлением копия проверяется.</p>
        <div className="flex gap-2">
          <Button onClick={async () => {
            const file = await unwrap(window.realty.exportBackup());
            setMessage(file ? `Сохранено: ${file}` : "Сохранение отменено.");
          }}>Экспортировать</Button>
          <Button variant="soft" onClick={async () => {
            try {
              const info = await unwrap(window.realty.inspectBackup());
              if (!info) return;
              if (!confirm(`Копия от ${info.manifest.createdAt}, комплексов: ${info.complexes}. Текущая база будет заменена. Продолжить?`)) return;
              await unwrap(window.realty.restoreBackup(info.file));
            } catch (e) {
              setError(e instanceof Error ? e.message : "Ошибка");
            }
          }}>Восстановить</Button>
        </div>
      </section>
    </div>
  );
}
