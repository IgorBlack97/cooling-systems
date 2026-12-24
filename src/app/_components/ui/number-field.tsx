import type { InputHTMLAttributes } from "react";
import { CONTROL_CLASS, controlProps, FormField } from "./form-field";

export type NumberFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id" | "type"> & {
  name: string;
  label: string;
  error?: string;
  hint?: string;
};

/**
 * Whole numbers (quantity, threshold, coefficient in hundredths) and tenths of a gram (`step="0.1"`).
 * The value is sent as text and parsed by the domain; the browser never rounds it.
 */
export function NumberField({ name, label, error, hint, step, className = "", ...rest }: NumberFieldProps) {
  const decimal = step !== undefined && step !== "1";
  return (
    <FormField name={name} label={label} error={error} hint={hint}>
      <input
        type="text"
        inputMode={decimal ? "decimal" : "numeric"}
        step={step}
        className={`${CONTROL_CLASS} ${className}`}
        {...controlProps(name, error)}
        {...rest}
      />
    </FormField>
  );
}
