// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React from "react";
import { InputGroup, Intent, Menu, MenuItem } from "@blueprintjs/core";

import { matchingSuggestions } from "@/lib/formWidget";

const NONE_HIGHLIGHTED = -1;

// Safari ends the composition before the Enter that accepts a candidate, and
// tells that Enter apart by this key code only.
const INPUT_METHOD_KEY_CODE = 229;

const isForInputMethod = (event: React.KeyboardEvent) =>
  event.nativeEvent.isComposing || event.keyCode === INPUT_METHOD_KEY_CODE;

interface SuggestInputProps {
  id: string;
  value: string;
  suggestions: string[];
  placeholder?: string;
  intent: Intent;
  autoFocus: boolean;
  onChange: (value: string) => void;
  /** A key the list of suggestions had no use for. */
  onKeyDown: (event: React.KeyboardEvent) => void;
}

/**
 * A text input that lists the known values matching what is typed.
 *
 * Nothing is highlighted until the operator reaches for the list, so Enter
 * confirms the text as typed; on a highlighted suggestion it fills the input
 * and confirms nothing. A native `datalist` leaves that to each browser.
 * @param {SuggestInputProps} props - The value, its suggestions and handlers.
 * @returns {JSX.Element} The input, with its suggestions under it.
 */
export function SuggestInput({
  id,
  value,
  suggestions,
  placeholder,
  intent,
  autoFocus,
  onChange,
  onKeyDown,
}: Readonly<SuggestInputProps>): JSX.Element {
  const [isOpen, setIsOpen] = React.useState(false);
  const [highlighted, setHighlighted] = React.useState(NONE_HIGHLIGHTED);

  const matching = matchingSuggestions(suggestions, value);
  const listed = isOpen ? matching : [];
  const listId = `${id}-suggestions`;
  const optionId = (index: number) => `${listId}-${index}`;
  const list = React.useRef<HTMLUListElement>(null);

  React.useEffect(() => {
    list.current?.scrollIntoView({ block: "nearest" });
  }, [listed.length]);

  const close = () => {
    setIsOpen(false);
    setHighlighted(NONE_HIGHLIGHTED);
  };

  const pick = (suggestion: string) => {
    onChange(suggestion);
    close();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (isForInputMethod(event)) {
      return;
    }
    if (event.key === "ArrowDown" && !isOpen && matching.length > 0) {
      event.preventDefault();
      setIsOpen(true);
      return;
    }
    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      listed.length > 0
    ) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((current) =>
        Math.min(Math.max(current + step, NONE_HIGHLIGHTED), listed.length - 1),
      );
      return;
    }
    if (event.key === "Enter" && listed[highlighted] !== undefined) {
      event.preventDefault();
      pick(listed[highlighted]);
      return;
    }
    if (event.key === "Escape" && listed.length > 0) {
      event.stopPropagation();
      close();
      return;
    }
    onKeyDown(event);
  };

  return (
    <>
      <InputGroup
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listed.length > 0}
        aria-controls={listId}
        aria-activedescendant={
          listed[highlighted] === undefined ? undefined : optionId(highlighted)
        }
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        intent={intent}
        autoFocus={autoFocus}
        onFocus={() => setIsOpen(true)}
        onBlur={close}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
          setIsOpen(true);
          setHighlighted(NONE_HIGHLIGHTED);
          onChange(event.target.value);
        }}
        onKeyDown={handleKeyDown}
      />
      {listed.length > 0 && (
        // The margin keeps the list clear of the step's sticky buttons.
        <Menu id={listId} role="listbox" ulRef={list} className="scroll-mb-20">
          {listed.map((suggestion, index) => (
            <MenuItem
              key={suggestion}
              id={optionId(index)}
              roleStructure="listoption"
              text={suggestion}
              active={index === highlighted}
              // Before the input loses the focus, which closes the list.
              onMouseDown={(event: React.MouseEvent) => event.preventDefault()}
              onClick={() => pick(suggestion)}
            />
          ))}
        </Menu>
      )}
    </>
  );
}

export default SuggestInput;
