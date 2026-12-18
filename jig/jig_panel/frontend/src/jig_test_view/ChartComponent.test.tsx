// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import ChartComponent from "./ChartComponent";

interface DrawnFigure {
  data: Array<{ y: number[] }>;
  layout: { uirevision: number; width: number };
  config: object;
}

interface FullScreenFigure {
  layout: { width: number; height: number };
  config: { displayModeBar: boolean };
}

const { Plot } = vi.hoisted(() => ({
  Plot: vi.fn((_figure: unknown): null => null),
}));

vi.mock("react-plotly.js", () => ({ default: Plot }));

const lastFigure = (): DrawnFigure => Plot.mock.calls.at(-1)?.[0] as DrawnFigure;

beforeAll(async () => {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({ lng: "en", resources: {} });
  }
});

afterEach(() => {
  cleanup();
  Plot.mockClear();
  vi.restoreAllMocks();
});

describe("ChartComponent", () => {
  test(`given a chart read again from the run with the same content,
 when it is rendered again,
 then Plotly is handed the very same figure, which it does not redraw`, () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    const readAgain = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    const view = render(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={charts} title="Circle" containerWidth={600} />
      </I18nextProvider>,
    );
    const before = lastFigure();

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={readAgain} title="Circle" containerWidth={600} />
      </I18nextProvider>,
    );

    const after = lastFigure();
    expect(after.data).toBe(before.data);
    expect(after.layout).toBe(before.layout);
    expect(after.config).toBe(before.config);
  });

  test(`given the chart of another run, with other points,
 when it is rendered in place of the last one,
 then Plotly is handed the new points under another view, so it shows them whole`, () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    const changed = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.9], marker_name: "1 mm/s" }];
    const view = render(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={charts} title="Circle" containerWidth={600} />
      </I18nextProvider>,
    );
    const before = lastFigure();

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={changed} title="Circle" containerWidth={600} />
      </I18nextProvider>,
    );

    const after = lastFigure();
    expect(after.data[0].y).toEqual([0.2, 0.4, 0.9]);
    expect(before.layout.uirevision).toBe(1);
    expect(after.layout.uirevision).toBe(2);
  });

  test(`given a chart whose column got narrower,
 when it is rendered again,
 then Plotly is handed the new width under the same view, so it keeps the zoom`, () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    const sameCharts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    const view = render(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={charts} title="Circle" containerWidth={620} />
      </I18nextProvider>,
    );
    const before = lastFigure();

    view.rerender(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={sameCharts} title="Circle" containerWidth={420} />
      </I18nextProvider>,
    );

    const after = lastFigure();
    expect(before.layout.width).toBe(600);
    expect(after.layout.width).toBe(400);
    expect(before.layout.uirevision).toBe(1);
    expect(after.layout.uirevision).toBe(1);
  });

  test(`given a full-screen view left 642 by 624 px beside the step panel,
 when the chart is opened in full screen,
 then Plotly draws it 642 by 624 px, not after the whole window`, () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(642);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(624);
    render(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={charts} title="Circle" containerWidth={600} />
      </I18nextProvider>,
    );

    fireEvent.click(screen.getByTitle("chart.fullscreenButton"));

    const fullScreen = Plot.mock.calls
      .map(([figure]) => figure as FullScreenFigure)
      .filter((figure) => figure.config.displayModeBar)
      .at(-1);
    expect([fullScreen?.layout.width, fullScreen?.layout.height]).toEqual([642, 624]);
  });

  test(`given the chart open in full screen,
 when the operator moves to an answer of the step panel beside it,
 then the answer keeps the focus`, async () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    render(
      <I18nextProvider i18n={i18n}>
        <ChartComponent charts={charts} title="Circle" containerWidth={600} />
        <aside>
          <input aria-label="Measured power" />
        </aside>
      </I18nextProvider>,
    );
    fireEvent.click(screen.getByTitle("chart.fullscreenButton"));
    await act(() => new Promise((frame) => requestAnimationFrame(frame)));
    const answer = screen.getByLabelText("Measured power");

    await act(async () => {
      answer.focus();
      await new Promise((frame) => requestAnimationFrame(frame));
    });

    expect(answer).toHaveFocus();
  });

  test(`given the chart open in full screen,
 when the header, the page behind and the step panel are reached,
 then the header and the page are out of reach and the step panel is not`, () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    render(
      <I18nextProvider i18n={i18n}>
        <header id="panel-header" data-testid="header" />
        <div id="panel-page" data-testid="page">
          <ChartComponent charts={charts} title="Circle" containerWidth={600} />
        </div>
        <aside data-testid="step panel" />
      </I18nextProvider>,
    );

    fireEvent.click(screen.getByTitle("chart.fullscreenButton"));

    expect(screen.getByTestId("header")).toHaveAttribute("inert");
    expect(screen.getByTestId("page")).toHaveAttribute("inert");
    expect(screen.getByTestId("step panel")).not.toHaveAttribute("inert");
  });

  test(`given the chart open in full screen,
 when it is closed,
 then the header and the page behind are in reach again`, () => {
    const charts = [{ x_data: [0, 1, 2], y_data: [0.2, 0.4, 0.1], marker_name: "1 mm/s" }];
    render(
      <I18nextProvider i18n={i18n}>
        <header id="panel-header" data-testid="header" />
        <div id="panel-page" data-testid="page">
          <ChartComponent charts={charts} title="Circle" containerWidth={600} />
        </div>
        <aside data-testid="step panel" />
      </I18nextProvider>,
    );
    fireEvent.click(screen.getByTitle("chart.fullscreenButton"));

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.getByTestId("header")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("page")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("step panel")).not.toHaveAttribute("inert");
  });
});
