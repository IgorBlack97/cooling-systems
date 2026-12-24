import type { ReactNode } from "react";

export type FormFieldProps = {
  /** The input's `name`; the control must use id `field-<name>` so the label and the error are linked. */
  name: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
};

export const fieldId = (name: string) => `field-${name}`;
export const errorId = (name: string) => `${fieldId(name)}-error`;

/** Label, control and the error text right under the control. Text is rendered by React, never as HTML. */
export function FormField({ name, label, error, hint, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId(name)} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-muted">{hint}</p> : null}
      {error ? (
        <p id={errorId(name)} role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Props every control gets from its field wrapper. */
export function controlProps(name: string, error?: string) {
  return {
    id: fieldId(name),
    name,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? errorId(name) : undefined,
  };
}

export const CONTROL_CLASS =
  "min-h-11 w-full rounded-md border border-line bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/30 aria-invalid:border-danger-700";
