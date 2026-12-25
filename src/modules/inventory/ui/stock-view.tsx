"use client";

import { useState } from "react";
import { PART_KIND_LABELS, PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { formatMoney, unitPrice } from "@/shared/money";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ACTIONS_CELL, RecordCell, RecordRow, RecordTable } from "@/shared/ui/record-table";
import { ToneLegend } from "@/shared/ui/tone";
import { batchStatus, type StockBatch, totalRemaining } from "../domain/batch";
import { BatchDialog, DeleteBatchDialog, FrozenBatchDialog, RemainingDialog } from "./batch-dialogs";

type OpenDialog =
  | { type: "create"; kind: PartKind }
  | { type: "edit" | "remaining" | "delete"; batch: StockBatch };

const COLUMNS = [
  { key: "name", label: "Назва" },
  { key: "shop", label: "Магазин" },
  { key: "quantity", label: "Куплено", numeric: true },
  { key: "remaining", label: "Залишок", numeric: true },
  { key: "price", label: "Ціна/шт", numeric: true },
  { key: "status", label: "Статус" },
  { key: "actions", label: "" },
];

export function StockView({ batches }: { batches: StockBatch[] }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      {batches.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p>Склад порожній.</p>
          <Button onClick={() => setDialog({ type: "create", kind: "cooler" })}>Додати першу партію</Button>
        </div>
      ) : (
        <>
          <ToneLegend
            label="Кольори партій"
            items={[
              { tone: "waiting", label: "Активна" },
              { tone: "done", label: "Використана" },
            ]}
          />
          {PART_KINDS.map((kind) => (
            <KindSection
              key={kind}
              kind={kind}
              batches={batches.filter((batch) => batch.kind === kind)}
              open={setDialog}
            />
          ))}
        </>
      )}

      {dialog?.type === "create" && <BatchDialog kind={dialog.kind} onClose={close} />}
      {dialog?.type === "remaining" && <RemainingDialog batch={dialog.batch} onClose={close} />}
      {(dialog?.type === "edit" || dialog?.type === "delete") &&
        // A batch that orders took from only explains the rule.
        (dialog.batch.taken > 0 ? (
          <FrozenBatchDialog batch={dialog.batch} onClose={close} />
        ) : dialog.type === "edit" ? (
          <BatchDialog batch={dialog.batch} kind={dialog.batch.kind} onClose={close} />
        ) : (
          <DeleteBatchDialog batch={dialog.batch} onClose={close} />
        ))}
    </>
  );
}

function KindSection({
  kind,
  batches,
  open,
}: {
  kind: PartKind;
  batches: StockBatch[];
  open: (dialog: OpenDialog) => void;
}) {
  const total = totalRemaining(batches);

  return (
    <section className="flex flex-col gap-3 md:rounded-xl md:border md:bg-card md:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {PART_KIND_LABELS[kind].many} — разом {total}
        </h2>
        <Button variant="outline" onClick={() => open({ type: "create", kind })}>
          Додати партію
        </Button>
      </div>
      {batches.length === 0 ? (
        <p className="text-sm text-muted-foreground">Партій ще немає</p>
      ) : (
        <RecordTable columns={COLUMNS}>
          {batches.map((batch) => {
            const used = batchStatus(batch.remaining) === "used";
            return (
              <RecordRow
                key={batch.id}
                tone={used ? "done" : "waiting"}
                // A batch that orders took from keeps its data; only its remaining units change.
                onOpen={() => open({ type: batch.taken > 0 ? "remaining" : "edit", batch })}
              >
                <RecordCell title className="max-md:-order-2 max-md:col-span-4 md:min-w-48 md:whitespace-normal">
                  {batch.name}
                </RecordCell>
                <RecordCell label="Магазин" empty={!batch.shop} className="max-md:col-span-6">
                  {batch.shop ?? "—"}
                </RecordCell>
                <RecordCell label="Куплено" numeric>
                  {batch.quantity}
                </RecordCell>
                <RecordCell label="Залишок" numeric>
                  <span className="font-semibold">{batch.remaining}</span>
                  {batch.correction !== 0 && (
                    <Badge
                      variant="outline"
                      className="bg-card max-md:h-auto max-md:justify-start max-md:text-left max-md:whitespace-normal md:ml-2"
                    >
                      виправлено вручну {batch.correction > 0 ? "+" : ""}
                      {batch.correction}
                    </Badge>
                  )}
                </RecordCell>
                <RecordCell label="Ціна/шт" numeric>
                  {formatMoney(unitPrice(batch.priceMode, batch.priceAmount, batch.quantity))}
                </RecordCell>
                <RecordCell className="max-md:-order-1 max-md:col-span-2 max-md:items-end">
                  <Badge variant="outline" className="bg-card">
                    {used ? "використана" : "активна"}
                  </Badge>
                </RecordCell>
                <RecordCell controls className={ACTIONS_CELL}>
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "edit", batch })}>
                    Змінити
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "remaining", batch })}>
                    Залишок
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "delete", batch })}>
                    Видалити
                  </Button>
                </RecordCell>
              </RecordRow>
            );
          })}
        </RecordTable>
      )}
    </section>
  );
}
