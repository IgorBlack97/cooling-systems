import type { SelectHTMLAttributes } from "react";
import { CONTROL_CLASS, controlProps, FormField } from "./form-field";

export type SelectOption = { value: string; label: string };

export type SelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "name" | "id"> & {
  name: string;
  label: string;
  options: SelectOption[];
  /** Shown as the empty first choice, e.g. «Оберіть джерело». */
  placeholder?: string;
  error?: string;
  hint?: string;
};

export function SelectField({ name, label, options, placeholder, error, hint, className = "", ...rest }: SelectFieldProps) {
  return (
    <FormField name={name} label={label} error={error} hint={hint}>
      <select className={`${CONTROL_CLASS} ${className}`} {...controlProps(name, error)} {...rest}>
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}
