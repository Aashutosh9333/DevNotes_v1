import { badRequest } from "./errors";

/**
 * Reject parent assignments that would create a cycle in a tree
 * (categories, media folders). A cycle makes the involved rows
 * unreachable from the roots, so they silently vanish from tree UIs.
 * `parentOf` is the proposed full id -> parentId map.
 */
export function assertAcyclic(
  parentOf: Map<string, string | null>,
  label: string,
): void {
  for (const startId of parentOf.keys()) {
    const seen = new Set<string>();
    let current: string | null | undefined = startId;
    while (current) {
      if (seen.has(current)) {
        throw badRequest(`A ${label} cannot be its own ancestor`);
      }
      seen.add(current);
      current = parentOf.get(current);
    }
  }
}
