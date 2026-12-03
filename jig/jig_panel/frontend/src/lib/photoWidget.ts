// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** How many photos a photo widget wants, as the test declared it. */
export interface PhotoWidgetInfo {
  min_photos?: number;
  max_photos?: number;
  /** Token a phone uploads under after scanning the dialog's QR code. */
  capture_token?: string;
}

export interface PhotoBounds {
  min: number;
  max: number;
}

/** Where a photo the operator took stands with the server. */
export type PhotoUploadState = "uploading" | "uploaded" | "failed";

/** A photo in the dialog: shown at once from the device, uploaded behind it. */
export interface TakenPhoto {
  /** Identifies the photo in the dialog, before the server has named it. */
  key: string;
  /** An object URL of the local file, for the thumbnail. */
  previewUrl: string;
  state: PhotoUploadState;
  /** The id the server stored it under, once uploaded. */
  id?: string;
}

/** Why the dialog cannot be answered yet, or null when it can. */
export type PhotoProblem = "stillUploading" | "tooFew" | null;

const DEFAULT_MIN_PHOTOS = 1;
const DEFAULT_MAX_PHOTOS = 10;

/**
 * The bounds a widget declared, with the Python defaults for any left out.
 * @param {PhotoWidgetInfo | undefined} info - The widget description.
 * @returns {PhotoBounds} The fewest and most photos accepted.
 */
export const photoBounds = (info: PhotoWidgetInfo | undefined): PhotoBounds => ({
  min: info?.min_photos ?? DEFAULT_MIN_PHOTOS,
  max: info?.max_photos ?? DEFAULT_MAX_PHOTOS,
});

/**
 * The server ids of the photos that reached it, in the order they were taken.
 * @param {TakenPhoto[]} photos - The photos in the dialog.
 * @returns {string[]} Their ids.
 */
export const uploadedIds = (photos: TakenPhoto[]): string[] =>
  photos.flatMap((photo) =>
    photo.state === "uploaded" && photo.id ? [photo.id] : [],
  );

/**
 * What still stops the operator from answering.
 *
 * A failed upload does not count and does not block: the operator removes it
 * or takes the photo again.
 *
 * @param {TakenPhoto[]} photos - The photos in the dialog.
 * @param {number} minPhotos - The fewest photos the widget accepts.
 * @returns {PhotoProblem} The problem, or null.
 */
export const photoProblem = (
  photos: TakenPhoto[],
  minPhotos: number,
): PhotoProblem => {
  if (photos.some((photo) => photo.state === "uploading")) {
    return "stillUploading";
  }
  if (uploadedIds(photos).length < minPhotos) {
    return "tooFew";
  }
  return null;
};

/**
 * The answer the dialog sends: a JSON list of photo ids.
 * @param {TakenPhoto[]} photos - The photos in the dialog.
 * @returns {string} The answer.
 */
export const photoAnswer = (photos: TakenPhoto[]): string =>
  JSON.stringify(uploadedIds(photos));

/**
 * Send one photo to the server, which keeps it with the run.
 *
 * The body is the file itself; its type travels in `Content-Type`.
 *
 * @param {Blob} file - The photo.
 * @returns {Promise<string>} The id it was stored under.
 */
export async function uploadPhoto(file: Blob): Promise<string> {
  const response = await fetch("/api/upload_photo", {
    method: "POST",
    headers: { "Content-Type": file.type || "image/jpeg" },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Photo upload failed with status ${response.status}`);
  }
  const body = (await response.json()) as { id: string };
  return body.id;
}

/** A photo the server already holds, as the capture routes list it. */
export interface StoredPhoto {
  id: string;
}

/**
 * The photos a phone sent that the dialog neither shows nor had removed, as
 * dialog photos.
 * @param {TakenPhoto[]} shown - The photos in the dialog.
 * @param {ReadonlySet<string>} removedIds - Ids the operator removed from it.
 * @param {StoredPhoto[]} sent - The photos listed under the capture token.
 * @param {(id: string) => string} url - Where a stored photo is loaded from.
 * @returns {TakenPhoto[]} The new photos, already uploaded.
 */
export const newCapturedPhotos = (
  shown: TakenPhoto[],
  removedIds: ReadonlySet<string>,
  sent: StoredPhoto[],
  url: (id: string) => string,
): TakenPhoto[] => {
  const shownIds = new Set(shown.map((photo) => photo.id));
  return sent
    .filter((photo) => !shownIds.has(photo.id) && !removedIds.has(photo.id))
    .map((photo) => ({
      key: `captured-${photo.id}`,
      previewUrl: url(photo.id),
      state: "uploaded" as const,
      id: photo.id,
    }));
};
