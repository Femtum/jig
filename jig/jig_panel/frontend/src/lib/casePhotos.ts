// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** A photo attached to a case with `jig.set_case_photos`, as the report keeps it. */
export interface CasePhoto {
  id: string;
  sha256: string;
  received_at: string;
  bytes?: number;
  content_type?: string;
}

/**
 * Where the panel loads a stored photo from.
 * @param {string} id - The photo id.
 * @returns {string} Its URL on the panel server.
 */
export const photoUrl = (id: string): string =>
  `/api/photos/${encodeURIComponent(id)}`;

const isCasePhoto = (value: unknown): value is CasePhoto => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const photo = value as Record<string, unknown>;
  return (
    typeof photo.id === "string" &&
    typeof photo.sha256 === "string" &&
    typeof photo.received_at === "string"
  );
};

/**
 * The photos of a case, from a run document that may be older than photos
 * or hold a malformed entry: those are left out rather than drawn broken.
 * @param {unknown} value - The case's `photos` field.
 * @returns {CasePhoto[]} The photos that can be shown.
 */
export const casePhotos = (value: unknown): CasePhoto[] =>
  Array.isArray(value) ? value.filter(isCasePhoto) : [];

/**
 * When a photo reached the panel server, in the operator's locale.
 * @param {string} receivedAt - ISO time stored with the photo.
 * @param {string} [locale] - Locale to format in; the browser's by default.
 * @returns {string} The local date and time, or the stored text if unreadable.
 */
export const formatReceivedAt = (receivedAt: string, locale?: string): string => {
  const time = new Date(receivedAt);
  return Number.isNaN(time.getTime())
    ? receivedAt
    : time.toLocaleString(locale, { dateStyle: "medium", timeStyle: "medium" });
};
