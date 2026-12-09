import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TakenPhoto } from "@/lib/photoWidget";
import { PhotoWidgetComponent } from "./PhotoWidget";

const TOKEN = "t".repeat(32);
const URL_ON_HOTSPOT = `http://192.168.137.1:8000/capture/${TOKEN}`;

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
  i18n.addResourceBundle("en", "translation", {
    operatorDialog: {
      photo: {
        takePhoto: "Take photo",
        chooseFile: "Choose file",
        count: "{{count}} of {{max}} photos",
        scanHint: "Or scan with a phone",
        remove: "Remove",
      },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Harness({ captureToken }: { captureToken?: string }) {
  const [photos, setPhotos] = useState<TakenPhoto[]>([]);
  return (
    <I18nextProvider i18n={i18n}>
      <PhotoWidgetComponent
        photos={photos}
        setPhotos={setPhotos}
        bounds={{ min: 1, max: 3 }}
        problem={null}
        captureToken={captureToken}
      />
      <output data-testid="ids">{photos.map((photo) => photo.id).join(",")}</output>
    </I18nextProvider>
  );
}

/** The widget as a form field holds it: a setter rebuilt on every render. */
function FormFieldHarness({ captureToken }: { captureToken?: string }) {
  const [photos, setPhotos] = useState<TakenPhoto[]>([]);
  return (
    <I18nextProvider i18n={i18n}>
      <PhotoWidgetComponent
        photos={photos}
        setPhotos={(action) => setPhotos(action)}
        bounds={{ min: 1, max: 3 }}
        problem={null}
        captureToken={captureToken}
      />
      <output data-testid="ids">{photos.map((photo) => photo.id).join(",")}</output>
    </I18nextProvider>
  );
}

const serve = (url: string | null, sent: string[]) =>
  vi.fn(async (input: string) => ({
    ok: true,
    json: async () =>
      input.endsWith("/photos")
        ? { photos: sent.map((id) => ({ id })) }
        : { url },
  }));

describe("PhotoWidgetComponent with a phone", () => {
  it("shows a QR code to the capture page when the panel is on the network", async () => {
    vi.stubGlobal("fetch", serve(URL_ON_HOTSPOT, []));

    render(<Harness captureToken={TOKEN} />);

    expect(await screen.findByAltText(URL_ON_HOTSPOT)).toHaveAttribute(
      "src",
      `/api/capture/${TOKEN}/qr.svg`,
    );
  });

  it("shows no code when the panel is local only", async () => {
    const fetchMock = serve(null, []);
    vi.stubGlobal("fetch", fetchMock);

    render(<Harness captureToken={TOKEN} />);
    await act(async () => undefined);

    expect(fetchMock).toHaveBeenCalled();
    expect(screen.queryByText("Or scan with a phone")).not.toBeInTheDocument();
  });

  it("adds the photos the phone sent to the dialog", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", serve(URL_ON_HOTSPOT, ["p1", "p2"]));

    render(<Harness captureToken={TOKEN} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    expect(screen.getByTestId("ids")).toHaveTextContent("p1,p2");
  });

  it("does not bring back a phone photo the operator removed", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", serve(URL_ON_HOTSPOT, ["p1", "p2"]));
    render(<Harness captureToken={TOKEN} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    expect(screen.getByTestId("ids").textContent).toBe("p2");
  });

  it("keeps taking them when its caller rebuilds the setter mid-poll", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", serve(URL_ON_HOTSPOT, ["p1", "p2"]));
    const { rerender } = render(<FormFieldHarness captureToken={TOKEN} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    rerender(<FormFieldHarness captureToken={TOKEN} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    expect(screen.getByTestId("ids")).toHaveTextContent("p1,p2");
  });

  it("takes the next phone photo once a removed one leaves a place", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", serve(URL_ON_HOTSPOT, ["p1", "p2", "p3", "p4"]));
    render(<Harness captureToken={TOKEN} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    expect(screen.getByTestId("ids").textContent).toBe("p2,p3,p4");
  });
});
