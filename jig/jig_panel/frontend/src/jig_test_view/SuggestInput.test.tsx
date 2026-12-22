// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Intent } from "@blueprintjs/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { SuggestInput } from "./SuggestInput";

beforeEach(() => {
  // jsdom lays nothing out, so it has no scrolling.
  Element.prototype.scrollIntoView = vi.fn();
});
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

  test(`given a text an input method is composing,
 when Enter accepts its candidate,
 then no suggestion is picked and nothing is confirmed`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "ax{ArrowDown}");
    fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "Enter",
      isComposing: true,
    });

    expect(screen.getByRole("combobox")).toHaveValue("ax");
    expect(listed()).toEqual(["Motor-AX-1", "Motor-AX-2"]);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test(`given a text Safari has just finished composing,
 when the Enter that accepted the candidate arrives,
 then no suggestion is picked and nothing is confirmed`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "ax{ArrowDown}");
    fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "Enter",
      isComposing: false,
      keyCode: 229,
    });

    expect(screen.getByRole("combobox")).toHaveValue("ax");
    expect(listed()).toEqual(["Motor-AX-1", "Motor-AX-2"]);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test(`given the list closed with Escape,
 when the down arrow is pressed,
 then the list opens again and the caret stays`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "ax{Escape}");
    const isLeftToTheInput = fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "ArrowDown",
    });

    expect(isLeftToTheInput).toBe(false);
    expect(listed()).toEqual(["Motor-AX-1", "Motor-AX-2"]);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test(`given a text no suggestion holds,
 when an arrow is pressed,
 then the key is left to the input`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "New-Part-3");
    const isLeftToTheInput = fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "ArrowUp",
    });

    expect(isLeftToTheInput).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test(`given suggestions that open under the input,
 when they are listed,
 then the list is scrolled into view`, async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await userEvent.type(screen.getByRole("combobox"), "ax");

    expect(
      vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1),
    ).toBe(screen.getByRole("listbox"));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
