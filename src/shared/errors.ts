export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/** A validation failure tied to a form field; the form shows `message` next to that field. */
export function validationError(field: string, message: string): AppError {
  return new AppError(`validation.${field}`, message);
}
