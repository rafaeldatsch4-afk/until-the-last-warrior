export type IllustrationVariantSets = {
  variants?: Record<string, string>;
  superVariants?: Record<string, string>;
};

export function illustrationVariantKey(
  atlas: IllustrationVariantSets,
  logical: string,
  authored: string | undefined,
  superCast: boolean,
) {
  if (superCast) {
    const alternate = authored && atlas.superVariants?.[authored] ? authored : logical;
    if (atlas.superVariants?.[alternate]) return { key: alternate, frame: atlas.superVariants[alternate] };
  }
  const key = authored && atlas.variants?.[authored] ? authored : logical;
  return { key, frame: atlas.variants?.[key] };
}
