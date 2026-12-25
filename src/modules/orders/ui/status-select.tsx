"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { type OrderStatus, STATUS_LABELS } from "../domain/order";

// Cancelling is not offered here: it is a separate, confirmed action.
const ITEMS = (["in_progress", "done"] as const).map((value) => ({ value, label: STATUS_LABELS[value] }));

export function StatusSelect({
  order,
  disabled,
  onChange,
}: {
  order: { id: number; status: OrderStatus };
  disabled: boolean;
  onChange: (status: string) => void;
}) {
  return (
    <Select items={ITEMS} value={order.status} disabled={disabled} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger size="sm" className="bg-card" aria-label={`Стан замовлення ${order.id}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
