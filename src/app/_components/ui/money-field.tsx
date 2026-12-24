import type { InputHTMLAttributes } from "react";
import { CONTROL_CLASS, controlProps, FormField } from "./form-field";

export type MoneyFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id" | "type"> & {
  name: string;
  label: string;
  error?: string;
  hint?: string;
};

/** Hryvnias with two decimals, typed as text («1700,50»); the server converts it to kopecks. */
export function MoneyField({ name, label, error, hint, className = "", ...rest }: MoneyFieldProps) {
  return (
    <FormField name={name} label={label} error={error} hint={hint}>
      <div className="relative">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={`${CONTROL_CLASS} pr-9 ${className}`}
          {...controlProps(name, error)}
          {...rest}
        />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
          ₴
        </span>
      </div>
    </FormField>
  );
}
