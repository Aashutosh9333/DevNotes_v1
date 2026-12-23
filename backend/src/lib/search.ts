/**
 * Escape a user search term for use inside a SQL LIKE/ILIKE pattern
 * (Prisma `contains`). Without this, `%` and `_` in the term act as
 * wildcards — e.g. searching "%" would match every row. PostgreSQL's
 * default LIKE escape character is the backslash.
 */
export function escapeLikeSearch(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
