/**
 * Canonical UI entry points for the early-access flow.
 *
 * `source` identifies CTA placement only. It is not an acquisition channel,
 * lifecycle stage, or permanent lead-type field.
 */
export const ACTIVE_EARLY_ACCESS_SOURCES = [
  "header",
  "mobile_header",
  "hero",
  "product_preview",
  "comparison",
  "organization_cta",
  "organization_cta_design_partner",
  "final_cta",
  "final_cta_design_partner",
  "faq",
  "mobile_sticky",
] as const;

/**
 * Accepted temporarily for compatibility with previously deployed clients.
 * These values are not emitted by the current frontend and should not be used
 * for new CTA placements.
 */
export const DEPRECATED_EARLY_ACCESS_SOURCES = [
  "report_copy",
  "report_preview",
] as const;

export const ACCEPTED_EARLY_ACCESS_SOURCES = [
  ...ACTIVE_EARLY_ACCESS_SOURCES,
  ...DEPRECATED_EARLY_ACCESS_SOURCES,
] as const;

export type ActiveEarlyAccessSource = typeof ACTIVE_EARLY_ACCESS_SOURCES[number];
export type AcceptedEarlyAccessSource = typeof ACCEPTED_EARLY_ACCESS_SOURCES[number];

export function isAcceptedEarlyAccessSource(value: string): value is AcceptedEarlyAccessSource {
  return (ACCEPTED_EARLY_ACCESS_SOURCES as readonly string[]).includes(value);
}
