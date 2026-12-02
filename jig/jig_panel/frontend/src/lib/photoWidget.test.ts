import { describe, expect, it } from "vitest";

import {
  newCapturedPhotos,
  photoAnswer,
  photoBounds,
  photoProblem,
  type TakenPhoto,
} from "./photoWidget";

const photo = (
  state: TakenPhoto["state"],
  id?: string,
): TakenPhoto => ({ key: `${state}-${id}`, previewUrl: "blob:x", state, id });

describe("photoBounds", () => {
  it("uses the Python defaults for bounds left out", () => {
    expect(photoBounds(undefined)).toEqual({ min: 1, max: 10 });
  });

  it("keeps the bounds the test declared", () => {
    expect(photoBounds({ min_photos: 0, max_photos: 2 })).toEqual({
      min: 0,
      max: 2,
    });
  });
});

describe("photoProblem", () => {
  it("waits for every upload to finish", () => {
    expect(photoProblem([photo("uploaded", "a"), photo("uploading")], 1)).toBe(
      "stillUploading",
    );
  });

  it("does not count a failed upload", () => {
    expect(photoProblem([photo("failed")], 1)).toBe("tooFew");
  });

  it("accepts enough uploaded photos", () => {
    expect(photoProblem([photo("uploaded", "a"), photo("failed")], 1)).toBe(
      null,
    );
  });

  it("accepts no photo when none is required", () => {
    expect(photoProblem([], 0)).toBe(null);
  });
});

describe("photoAnswer", () => {
  it("sends the ids of the uploaded photos, in order", () => {
    expect(
      photoAnswer([photo("uploaded", "a"), photo("failed"), photo("uploaded", "b")]),
    ).toBe('["a","b"]');
  });
});

describe("newCapturedPhotos", () => {
  it("adds the photos a phone sent, once each", () => {
    const shown = [photo("uploaded", "a")];
    const added = newCapturedPhotos(
      shown,
      new Set(),
      [{ id: "a" }, { id: "b" }],
      (id) => `/api/photos/${id}`,
    );

    expect(added).toEqual([
      {
        key: "captured-b",
        previewUrl: "/api/photos/b",
        state: "uploaded",
        id: "b",
      },
    ]);
  });

  it("leaves out a photo the operator removed from the dialog", () => {
    const shown: TakenPhoto[] = [];
    const added = newCapturedPhotos(
      shown,
      new Set(["a"]),
      [{ id: "a" }, { id: "b" }],
      (id) => `/api/photos/${id}`,
    );

    expect(added).toEqual([
      {
        key: "captured-b",
        previewUrl: "/api/photos/b",
        state: "uploaded",
        id: "b",
      },
    ]);
  });
});
