/**
 * Bases — client navigation helper (Work Unit J, peripheral).
 *
 * A base IS a page (flagged `is_base`), but it renders through the dedicated
 * `/base/:pageId` route (keyed by the base's page id, not a slug) rather than
 * the normal `/s/:spaceSlug/p/:slug` page route. Every place that would send a
 * user to a base — the space tree, favorites, a fresh convert/create — routes
 * through here so the target path stays defined in one spot.
 */
export const buildBaseUrl = (pageId: string): string => `/base/${pageId}`;
