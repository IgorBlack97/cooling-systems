"use client";

import { type ComponentProps, useId } from "react";
import { Field, FieldError, FieldLabel } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";

type TextFieldProps = Omit<ComponentProps<typeof Input>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  error?: string;
};

// A labelled input with the message of a refused server action under it.
export function TextField({ label, error, onChange, ...props }: TextFieldProps) {
  const id = useId();

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange?.(event.target.value)}
        {...props}
      />
      <FieldError>{error}</FieldError>
    </Field>
  );
}
