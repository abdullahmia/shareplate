export function sanitizeFieldText(value: string | null | undefined): string {
  return (value ?? '').trim();
}
