"use client";

import { Checkbox } from "@/shared/ui/checkbox";
import { Label } from "@/shared/ui/label";
import { Input } from "@/shared/ui/input";
import { SelectField } from "@/shared/ui/select-field";
import { type ListFilters, STATUS_FILTERS } from "../domain/list-filters";
import { ORDER_STATUSES, STATUS_LABELS } from "../domain/order";

const ALL = "all";
const STATUS_ITEMS = [
  { value: ALL, label: "Усі" },
  ...ORDER_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
  { value: "in_work", label: "Прийняте й відправлене" },
];
const PAID_ITEMS = [
  { value: ALL, label: "Усі" },
  { value: "unpaid", label: "Невиплачені" },
  { value: "paid", label: "Виплачені" },
];

export function FilterBar({
  filters,
  search,
  onSearch,
  onChange,
}: {
  filters: ListFilters;
  search: string;
  onSearch: (value: string) => void;
  onChange: (patch: Partial<ListFilters>) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-end gap-4">
      <Input
        className="sm:max-w-xs"
        aria-label="Пошук: ТТН або ім'я"
        placeholder="Пошук: ТТН або ім'я"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      <div className="w-[calc(50%-0.5rem)] sm:w-40">
        <SelectField
          label="Стан"
          value={filters.status ?? ALL}
          items={STATUS_ITEMS}
          onChange={(value) => onChange({ status: STATUS_FILTERS.find((status) => status === value) })}
        />
      </div>
      <div className="w-[calc(50%-0.5rem)] sm:w-40">
        <SelectField
          label="Виплата"
          value={filters.paid ?? ALL}
          items={PAID_ITEMS}
          onChange={(value) => onChange({ paid: value === "paid" || value === "unpaid" ? value : undefined })}
        />
      </div>
      <Label className="h-10 md:h-8">
        <Checkbox checked={filters.deleted ?? false} onCheckedChange={(deleted) => onChange({ deleted })} />
        Видалені
      </Label>
    </div>
  );
}
