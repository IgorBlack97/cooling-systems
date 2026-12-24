import type { InputHTMLAttributes } from "react";
import { fieldId } from "./form-field";

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id" | "type"> & {
  name: string;
  label: string;
};

export function Checkbox({ name, label, className = "", ...rest }: CheckboxProps) {
  return (
    <label htmlFor={fieldId(name)} className="flex min-h-11 items-center gap-3 text-sm text-ink">
      <input id={fieldId(name)} name={name} type="checkbox" className={`size-5 accent-brand-600 ${className}`} {...rest} />
      <span>{label}</span>
    </label>
  );
}
