export type CompletenessGapId =
  | "price"
  | "apartments"
  | "apartmentDetails"
  | "programs"
  | "delivery"
  | "stage"
  | "contacts"
  | "verified";

export interface CompletenessGap {
  id: CompletenessGapId;
  label: string;
  priority: number;
}

export interface CompletenessInput {
  pricePerM2Min: number | null;
  pricePerM2Max: number | null;
  apartmentCount: number;
  availableLikeCount: number;
  apartmentsWithBasics: number;
  programCount: number;
  deliveryYearFrom: number | null;
  deliveryYearTo: number | null;
  deliveryLabel: string;
  constructionStage: string;
  contactCount: number;
  developerPhone: string | null | undefined;
  lastVerifiedAt: string | null;
  dataStatus?: string;
}

export interface CompletenessResult {
  gaps: CompletenessGap[];
  done: number;
  total: number;
  percent: number;
  /** incomplete | partial | complete — for match readiness */
  dataStatus: "incomplete" | "partial" | "complete";
  /** Short reason for fill queue */
  missingSummary: string;
  queueKind: "incomplete" | "partial" | "no_apartments" | "no_programs" | "stale" | "ok";
}

const CHECKS: { id: CompletenessGapId; label: string; priority: number; ok: (input: CompletenessInput) => boolean }[] = [
  {
    id: "price",
    label: "Нет цены м²",
    priority: 1,
    ok: (input) => input.pricePerM2Min != null || input.pricePerM2Max != null,
  },
  {
    id: "apartments",
    label: "Нет карточек квартир",
    priority: 2,
    ok: (input) => input.apartmentCount > 0,
  },
  {
    id: "apartmentDetails",
    label: "У квартир нет комнат/площади/статуса",
    priority: 3,
    ok: (input) => input.apartmentCount === 0 || input.apartmentsWithBasics > 0,
  },
  {
    id: "programs",
    label: "Нет программ рассрочки",
    priority: 4,
    ok: (input) => input.programCount > 0,
  },
  {
    id: "delivery",
    label: "Не указан срок сдачи",
    priority: 5,
    ok: (input) => Boolean(input.deliveryLabel?.trim()) || input.deliveryYearFrom != null || input.deliveryYearTo != null,
  },
  {
    id: "stage",
    label: "Не указана стадия строительства",
    priority: 6,
    ok: (input) => Boolean(input.constructionStage) && input.constructionStage !== "unknown",
  },
  {
    id: "contacts",
    label: "Нет контактов",
    priority: 7,
    ok: (input) => input.contactCount > 0 || Boolean(input.developerPhone?.trim()),
  },
  {
    id: "verified",
    label: "Давно не проверялось",
    priority: 8,
    ok: (input) => {
      if (!input.lastVerifiedAt) return false;
      const cutoff = Date.now() - 45 * 24 * 3600 * 1000;
      return new Date(input.lastVerifiedAt).getTime() >= cutoff;
    },
  },
];

export function completeness(input: CompletenessInput): CompletenessResult {
  const gaps = CHECKS.filter((check) => !check.ok(input)).map(({ id, label, priority }) => ({ id, label, priority }));
  const total = CHECKS.length;
  const done = total - gaps.length;
  const percent = Math.round((done / total) * 100);

  const hasPrice = CHECKS[0].ok(input);
  const hasUnits = input.apartmentCount > 0;
  let dataStatus: CompletenessResult["dataStatus"] = "incomplete";
  if (hasPrice && hasUnits && input.programCount > 0 && gaps.length <= 2) dataStatus = "complete";
  else if (hasPrice || hasUnits || input.programCount > 0) dataStatus = "partial";

  let queueKind: CompletenessResult["queueKind"] = "ok";
  if (!hasPrice && !hasUnits) queueKind = "incomplete";
  else if (!hasUnits) queueKind = "no_apartments";
  else if (input.programCount === 0 && hasPrice) queueKind = "no_programs";
  else if (gaps.some((g) => g.id === "verified")) queueKind = "stale";
  else if (dataStatus === "partial" || gaps.length) queueKind = "partial";

  return {
    gaps,
    done,
    total,
    percent,
    dataStatus,
    missingSummary: gaps.slice(0, 3).map((g) => g.label).join(" · ") || "Карточка готова к подбору",
    queueKind,
  };
}

export function deriveDataStatus(input: CompletenessInput): CompletenessResult["dataStatus"] {
  return completeness(input).dataStatus;
}
