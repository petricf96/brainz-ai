/**
 * Query-key convention helpers.
 *
 * Feature modules own their key factories (e.g. `sourcesQueryKeys`).
 * Keys are hierarchical arrays: [domain, scope..., filters].
 *
 * Do not scatter ad-hoc string arrays in components.
 */
export type QueryKeyPart = string | number | boolean | null | undefined;

export function createQueryKeys<
  TDomain extends string,
  TFactories extends Record<string, (...args: never[]) => readonly unknown[]>,
>(domain: TDomain, factories: TFactories) {
  return {
    all: [domain] as const,
    ...factories,
  };
}
