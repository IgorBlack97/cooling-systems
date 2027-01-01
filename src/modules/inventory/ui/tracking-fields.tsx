import { ExternalLink, Plus, X } from "lucide-react";
import { purchaseTrackingUrl } from "@/shared/lib/carrier";
import { cn } from "@/shared/lib/utils";
import type { FieldErrors } from "@/shared/lib/validation";
import { Button, buttonVariants } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/form-field";

// One input per parcel: a purchase may come in several.
export function TrackingFields({
  numbers,
  onChange,
  errors,
  disabled,
}: {
  numbers: string[];
  onChange: (numbers: string[]) => void;
  errors: FieldErrors;
  disabled: boolean;
}) {
  return (
    <>
      {numbers.map((number, index) => {
        const label = numbers.length === 1 ? "Трек-номер" : `Трек-номер ${index + 1}`;
        const url = purchaseTrackingUrl(number);
        return (
          <TextField
            key={index}
            label={label}
            value={number}
            onChange={(value) => onChange(numbers.with(index, value))}
            error={errors[`trackingNumbers.${index}`]}
            disabled={disabled}
            actions={
              <>
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "text-muted-foreground max-md:size-9")}
                    aria-label={`Відстежити: ${label}`}
                    title="Відстежити"
                  >
                    <ExternalLink aria-hidden />
                  </a>
                )}
                {numbers.length > 1 && !disabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground max-md:size-9"
                    aria-label={`Прибрати: ${label}`}
                    title="Прибрати"
                    onClick={() => onChange(numbers.toSpliced(index, 1))}
                  >
                    <X aria-hidden />
                  </Button>
                )}
              </>
            }
          />
        );
      })}
      {!disabled && (
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => onChange([...numbers, ""])}>
          <Plus aria-hidden />
          Ще трек-номер
        </Button>
      )}
    </>
  );
}
