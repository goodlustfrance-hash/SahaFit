/**
 * Query kept when switching between sign-in and sign-up: where to go back afterwards ("redirect") and why the visitor
 * came ("from=members" shows the members-only notice). "" when there is none.
 */
export function authQuery(searchParams: { get(name: string): string | null }): string {
  const query = new URLSearchParams();
  for (const name of ["redirect", "from"]) {
    const value = searchParams.get(name);
    if (value) query.set(name, value);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
