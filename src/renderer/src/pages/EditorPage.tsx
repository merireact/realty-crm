import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, MapPin, Plus, Search } from "lucide-react";
import { ppm, unwrap } from "../lib/format";
import { Button, Field, Modal, Select, TextInput } from "../components/ui";

export function EditorPage() {
  const [rows, setRows] = useState<ComplexCard[]>([]);
  const [districts, setDistricts] = useState<DistrictRow[]>([]);
  const [developers, setDevelopers] = useState<DeveloperRow[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [developerId, setDeveloperId] = useState("");
  const [newDeveloper, setNewDeveloper] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const load = () => unwrap(window.realty.complexes()).then(setRows);
  useEffect(() => {
    load();
    unwrap(window.realty.districts()).then(setDistricts);
    unwrap(window.realty.developers()).then(setDevelopers);
  }, []);
  const visible = rows.filter((row) => `${row.name} ${row.developerName} ${row.districtName}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Редактор ЖК</h1>
          <p className="text-muted">Все проекты в базе. Изменения пишутся сразу.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus size={15} /> Добавить ЖК</Button>
      </header>
      <div className="relative max-w-md">
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted" />
        <TextInput className="!pl-10" placeholder="Поиск" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-muted"><tr><th className="py-2">ЖК</th><th>Застройщик</th><th>Район</th><th>м²</th><th>Свободно</th><th>Данные</th><th></th></tr></thead>
        <tbody>
          {visible.map((row) => (
            <tr key={row.id} className="border-t border-line">
              <td className="py-3 font-medium">{row.name}</td>
              <td>{row.developerName}</td>
              <td>{row.districtName}</td>
              <td>{ppm(row.pricePerM2Min, row.pricePerM2Max, row.priceCurrency)}</td>
              <td>{row.availableCount}</td>
              <td>{row.dataStatus === "incomplete" ? "только название" : "есть карточка"}</td>
              <td className="space-x-2 text-right">
                <button className="text-accent-strong" onClick={() => navigate(`/complexes/${row.id}/edit`)}>Редактировать</button>
                <button className="text-danger" onClick={async () => {
                  if (!confirm(`Удалить «${row.name}» вместе с квартирами, программами и фото?`)) return;
                  await unwrap(window.realty.deleteComplex(row.id));
                  load();
                }}>Удалить</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {open && (
        <Modal title="Новый ЖК" onClose={() => setOpen(false)}>
          <div className="space-y-3">
            <Field label="Название"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Район" icon={<MapPin size={14} />}>
              <Select value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
                <option value="">Выберите</option>
                {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Застройщик из базы" icon={<Building2 size={14} />}>
              <Select value={developerId} onChange={(e) => setDeveloperId(e.target.value)}>
                <option value="">Новый</option>
                {developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            {!developerId && <Field label="Новый застройщик"><TextInput value={newDeveloper} onChange={(e) => setNewDeveloper(e.target.value)} /></Field>}
            {error && <div className="text-sm text-danger">{error}</div>}
            <Button onClick={async () => {
              try {
                const id = await unwrap(window.realty.createComplex({ name, districtId, developerId: developerId || undefined, developerName: newDeveloper }));
                navigate(`/complexes/${id}/edit`);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Ошибка");
              }
            }}>Создать</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
