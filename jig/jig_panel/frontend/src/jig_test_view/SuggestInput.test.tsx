// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Intent } from "@blueprintjs/core";
import { afterEach, describe, expect, test, vi } from "vitest";

import { SuggestInput } from "./SuggestInput";

afterEach(cleanup);

/** Holds the value, as the form does, and reports Enter as confirming it. */
function Harness({ onConfirm }: { onConfirm: (value: string) => void }) {
  const [value, setValue] = React.useState("");
  return (
    <SuggestInput
      id="serial"
      value={value}
      suggestions={["Motor-AX-1", "Motor-AX-2", "Camera-7"]}
      intent={Intent.NONE}
      autoFocus={false}
      onChange={setValue}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          onConfirm(value);
        }
      }}
    />
  );
}

const listed = () =>
  screen.queryAllByRole("option").map((option) => option.textContent);

describe("SuggestInput", () => {
  test(`given part of a known value typed,
 when Enter is pressed with nothing highlighted,
 then the text is confirmed as typed`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "ax{Enter}");

    expect(listed()).toEqual(["Motor-AX-1", "Motor-AX-2"]);
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith("ax");
  });

  test(`given a suggestion reached with the arrows,
 when Enter is pressed,
 then it fills the input and confirms nothing`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(
      screen.getByRole("combobox"),
      "ax{ArrowDown}{ArrowDown}{Enter}",
    );

    expect(screen.getByRole("combobox")).toHaveValue("Motor-AX-2");
    expect(listed()).toEqual([]);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test(`given the suggestions listed,
 when one is clicked,
 then it fills the input and the list closes`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "cam");
    await userEvent.click(screen.getByText("Camera-7"));

    expect(screen.getByRole("combobox")).toHaveValue("Camera-7");
    expect(listed()).toEqual([]);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test(`given the suggestions listed,
 when the input is left,
 then the list closes and the text stays`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "New-Part-3");
    fireEvent.blur(screen.getByRole("combobox"));

    expect(screen.getByRole("combobox")).toHaveValue("New-Part-3");
    expect(listed()).toEqual([]);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
