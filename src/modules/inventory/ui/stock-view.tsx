"use client";

import { useState } from "react";
import { PART_KIND_LABELS, PART_KINDS, type PartKind } from "@/shared/lib/parts";
import { formatMoney, unitPrice } from "@/shared/money";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { batchStatus, type StockBatch, totalRemaining } from "../domain/batch";
import { BatchDialog, DeleteBatchDialog, FrozenBatchDialog, RemainingDialog } from "./batch-dialogs";

type OpenDialog =
  | { type: "create"; kind: PartKind }
  | { type: "edit" | "remaining" | "delete"; batch: StockBatch };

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
        PART_KINDS.map((kind) => (
          <KindSection
            key={kind}
            kind={kind}
            batches={batches.filter((batch) => batch.kind === kind)}
            open={setDialog}
          />
        ))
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
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Назва</TableHead>
              <TableHead>Магазин</TableHead>
              <TableHead className="text-right">Куплено</TableHead>
              <TableHead>Залишок</TableHead>
              <TableHead className="text-right">Ціна/шт</TableHead>
              <TableHead>Статус</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {batches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell>{batch.name}</TableCell>
                <TableCell>{batch.shop ?? "—"}</TableCell>
                <TableCell className="text-right">{batch.quantity}</TableCell>
                <TableCell>
                  {batch.remaining}
                  {batch.correction !== 0 && (
                    <Badge variant="outline" className="ml-2">
                      виправлено вручну {batch.correction > 0 ? "+" : ""}
                      {batch.correction}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {formatMoney(unitPrice(batch.priceMode, batch.priceAmount, batch.quantity))}
                </TableCell>
                <TableCell>
                  <Badge variant={batchStatus(batch.remaining) === "used" ? "secondary" : "default"}>
                    {batchStatus(batch.remaining) === "used" ? "використана" : "активна"}
                  </Badge>
                </TableCell>
                <TableCell className="flex justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "edit", batch })}>
                    Змінити
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "remaining", batch })}>
                    Залишок
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => open({ type: "delete", batch })}>
                    Видалити
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
