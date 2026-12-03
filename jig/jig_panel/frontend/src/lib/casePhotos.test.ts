import { describe, expect, it } from "vitest";

import { casePhotos, formatReceivedAt, photoUrl } from "./casePhotos";

const photo = {
  id: "a".repeat(32),
  sha256: "b".repeat(64),
  received_at: "2026-12-01T19:51:59+00:00",
};

describe("casePhotos", () => {
  it("keeps the photos the report holds", () => {
    expect(casePhotos([photo])).toEqual([photo]);
  });

  it("shows nothing for a run document older than photos", () => {
    expect(casePhotos(undefined)).toEqual([]);
  });

  it("leaves out an entry it cannot draw", () => {
    expect(casePhotos([photo, { id: 3 }, null])).toEqual([photo]);
  });
});

describe("photoUrl", () => {
  it("points at the photo route", () => {
    expect(photoUrl("abc")).toBe("/api/photos/abc");
  });
});

describe("formatReceivedAt", () => {
  it("keeps text it cannot read as a time", () => {
    expect(formatReceivedAt("yesterday")).toBe("yesterday");
  });

  it("formats a stored time", () => {
    expect(formatReceivedAt(photo.received_at, "en-CA")).toContain("2026");
  });
});
