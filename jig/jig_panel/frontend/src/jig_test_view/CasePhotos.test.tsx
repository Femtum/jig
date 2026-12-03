import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { CasePhotos } from "./CasePhotos";

const photo = {
  id: "a".repeat(32),
  sha256: "b".repeat(64),
  received_at: "2026-12-01T19:51:59+00:00",
};

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    casePhotos: {
      title: "Photo",
      open: "Open photo {{index}}",
      takenAt: "Taken",
      sha256: "SHA-256",
      openOriginal: "Open the original",
    },
  });
});

afterEach(cleanup);

const renderPhotos = (photos = [photo]) =>
  render(
    <I18nextProvider i18n={i18n}>
      <CasePhotos photos={photos} caseName="Photograph the laser box" />
    </I18nextProvider>,
  );

describe("CasePhotos", () => {
  it("draws nothing for a case without photos", () => {
    const { container } = renderPhotos([]);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows a thumbnail per photo, loaded from the photo route", () => {
    renderPhotos([photo, { ...photo, id: "c".repeat(32) }]);

    const thumbnails = screen.getAllByRole("button", { name: /Open photo/ });
    expect(thumbnails).toHaveLength(2);
    expect(thumbnails[0].querySelector("img")).toHaveAttribute(
      "src",
      `/api/photos/${photo.id}`,
    );
  });

  it("opens a photo large with its hash", async () => {
    renderPhotos();

    await userEvent.click(screen.getByRole("button", { name: "Open photo 1" }));

    expect(screen.getByRole("dialog")).toHaveTextContent(photo.sha256);
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Photograph the laser box",
    );
  });
});
