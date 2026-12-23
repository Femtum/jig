// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";

import { CaseProgressBar } from "./CaseProgressBar";

afterEach(cleanup);

describe("CaseProgressBar", () => {
  test(`given 100 frames of 400,
 when the bar is drawn,
 then it is a quarter full and tells the count`, () => {
    const progress = { label: "Frames acquired", done: 100, total: 400 };

    const { container } = render(<CaseProgressBar progress={progress} />);

    expect(container).toHaveTextContent("Frames acquired100 / 400");
    expect(
      container.querySelector("[data-slot=progress-indicator]"),
    ).toHaveStyle({ transform: "translateX(-75%)" });
  });

  test(`given 100 frames of 400,
 when a screen reader reaches the bar,
 then it is named after what it counts and holds the count`, () => {
    const progress = { label: "Frames acquired", done: 100, total: 400 };

    render(<CaseProgressBar progress={progress} />);

    const bar = screen.getByRole("progressbar", { name: "Frames acquired" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuemax", "400");
    expect(bar).toHaveAttribute("aria-valuetext", "100 / 400");
  });
});
