/** "Version {version}" with { version: "1.2.0" } → "Version 1.2.0"; an unknown placeholder stays as written. */
export function fillText(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => (name in values ? String(values[name]) : placeholder));
}
