import type { InputHTMLAttributes } from "react";
import { CONTROL_CLASS, controlProps, FormField } from "./form-field";

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id"> & {
  name: string;
  label: string;
  error?: string;
  hint?: string;
};

export function TextField({ name, label, error, hint, className = "", type = "text", ...rest }: TextFieldProps) {
  return (
    <FormField name={name} label={label} error={error} hint={hint}>
      <input type={type} className={`${CONTROL_CLASS} ${className}`} {...controlProps(name, error)} {...rest} />
    </FormField>
  );
}
