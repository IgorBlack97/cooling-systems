"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Dialog, DialogTrigger } from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { SheetContent, SheetFooter } from "@/shared/ui/sheet";

export function ColumnsDialog({
  columns,
  hidden,
  onChange,
}: {
  columns: { key: string; label: string }[];
  hidden: string[];
  onChange: (hidden: string[]) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Колонки</DialogTrigger>
      <SheetContent title="Колонки">
        <div className="grid grid-cols-2 gap-3">
          {columns.map(({ key, label }) => (
            <Label key={key}>
              <Checkbox
                checked={!hidden.includes(key)}
                onCheckedChange={(shown) =>
                  onChange(shown ? hidden.filter((other) => other !== key) : [...hidden, key])
                }
              />
              {label}
            </Label>
          ))}
        </div>
        <SheetFooter className="flex">
          <Button variant="outline" className="grow" onClick={() => onChange([])}>
            Показати всі
          </Button>
        </SheetFooter>
      </SheetContent>
    </Dialog>
  );
}
