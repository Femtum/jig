// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/**
 * The fields of a form dialog, as `FormWidget` serialises them on the Python
 * side, and the pure logic behind the form: which value each field starts
 * with, whether the current values may be confirmed, and what is answered.
 */

import {
  photoProblem,
  uploadedIds,
  type PhotoProblem,
  type TakenPhoto,
} from "./photoWidget";

interface FormFieldBase {
  name: string;
  label: string;
  hint?: string | null;
}

export interface NumberFieldInfo extends FormFieldBase {
  type: "number";
  default?: number | null;
  unit?: string | null;
  minimum?: number | null;
  maximum?: number | null;
  required: boolean;
}

export interface TextFieldInfo extends FormFieldBase {
  type: "text";
  default?: string | null;
  placeholder?: string | null;
  required: boolean;
  /** Known values, offered as the operator types; any other text is accepted. */
  suggestions?: string[];
}

export interface ChoiceFieldInfo extends FormFieldBase {
  type: "choice";
  options: string[];
  default?: string | null;
  required: boolean;
}

export interface BooleanFieldInfo extends FormFieldBase {
  type: "boolean";
  default?: boolean | null;
}

/** Photos taken in the form, beside its other fields. */
export interface PhotoFieldInfo extends FormFieldBase {
  type: "photo";
  min_photos: number;
  max_photos: number;
  /** Token a phone uploads under after scanning the field's QR code. */
  capture_token?: string;
}

export type FormFieldInfo =
  | NumberFieldInfo
  | TextFieldInfo
  | ChoiceFieldInfo
  | BooleanFieldInfo
  | PhotoFieldInfo;

/** What the operator has typed or ticked so far, keyed by field name. */
export type FormValues = Record<string, string | boolean>;

/** The photos of each photo field so far, keyed by field name. */
export type FormPhotos = Record<string, TakenPhoto[]>;

/** Why a photo field cannot be confirmed yet, keyed by field name. */
export type FormPhotoProblems = Record<string, PhotoProblem>;

/** What is posted for a form: text as typed, switches as booleans, photo ids. */
export type FormAnswer = Record<string, string | boolean | string[]>;

/** Why a field cannot be confirmed as it stands. */
export type FormFieldError =
  | { kind: "required" }
  | { kind: "notANumber" }
  | { kind: "belowMinimum"; minimum: number }
  | { kind: "aboveMaximum"; maximum: number };

export type FormErrors = Record<string, FormFieldError>;

/**
 * Tells the fields of a form from the option labels of a radio button or
 * checkbox widget, which share the `fields` key of the widget info.
 * @param {string[] | FormFieldInfo[] | undefined} fields - The `fields` of a widget.
 * @returns {boolean} True when they describe form fields.
 */
export function isFormFieldList(
  fields: string[] | FormFieldInfo[] | undefined,
): fields is FormFieldInfo[] {
  return (
    Array.isArray(fields) && fields.length > 0 && typeof fields[0] === "object"
  );
}

/**
 * The values a form opens with: every field prefilled with its default.
 * @param {FormFieldInfo[]} fields - The fields of the form.
 * @returns {FormValues} One entry per field.
 */
export function initialFormValues(fields: FormFieldInfo[]): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    switch (field.type) {
      case "number":
        values[field.name] =
          field.default === null || field.default === undefined
            ? ""
            : String(field.default);
        break;
      case "text":
      case "choice":
        values[field.name] = field.default ?? "";
        break;
      case "boolean":
        values[field.name] = field.default ?? false;
        break;
      case "photo":
        // Photos are not typed values: they live in `FormPhotos`.
        break;
    }
  }
  return values;
}

/**
 * Checks every field against its own rules.
 * @param {FormFieldInfo[]} fields - The fields of the form.
 * @param {FormValues} values - The current values.
 * @returns {FormErrors} The fields that cannot be confirmed; empty when all can.
 */
export function validateFormValues(
  fields: FormFieldInfo[],
  values: FormValues,
): FormErrors {
  const errors: FormErrors = {};
  for (const field of fields) {
    const error = validateField(field, values[field.name]);
    if (error) {
      errors[field.name] = error;
    }
  }
  return errors;
}

/**
 * The answer posted to the server. Text is trimmed, switches stay booleans
 * and a photo field answers the ids of its uploaded photos; the Python field
 * converts each value to its own type.
 * @param {FormFieldInfo[]} fields - The fields of the form.
 * @param {FormValues} values - The confirmed values.
 * @param {FormPhotos} photos - The photos of each photo field.
 * @returns {FormAnswer} One entry per field.
 */
export function formAnswer(
  fields: FormFieldInfo[],
  values: FormValues,
  photos: FormPhotos = {},
): FormAnswer {
  const answer: FormAnswer = {};
  for (const field of fields) {
    if (field.type === "photo") {
      answer[field.name] = uploadedIds(photos[field.name] ?? []);
      continue;
    }
    const value = values[field.name];
    answer[field.name] = typeof value === "string" ? value.trim() : value;
  }
  return answer;
}

/**
 * What still stops each photo field from being confirmed: a photo still
 * uploading, or fewer photos than the field requires.
 * @param {FormFieldInfo[]} fields - The fields of the form.
 * @param {FormPhotos} photos - The photos of each photo field.
 * @returns {FormPhotoProblems} The fields with a problem; empty when none has.
 */
export function formPhotoProblems(
  fields: FormFieldInfo[],
  photos: FormPhotos,
): FormPhotoProblems {
  const problems: FormPhotoProblems = {};
  for (const field of fields) {
    if (field.type !== "photo") {
      continue;
    }
    const problem = photoProblem(photos[field.name] ?? [], field.min_photos);
    if (problem) {
      problems[field.name] = problem;
    }
  }
  return problems;
}

function validateField(
  field: FormFieldInfo,
  value: string | boolean | undefined,
): FormFieldError | null {
  if (field.type === "boolean" || field.type === "photo") {
    return null;
  }
  const text = typeof value === "string" ? value.trim() : "";
  if (text === "") {
    return field.required ? { kind: "required" } : null;
  }
  if (field.type === "number") {
    return validateNumber(field, text);
  }
  return null;
}

function validateNumber(
  field: NumberFieldInfo,
  text: string,
): FormFieldError | null {
  const value = Number(text);
  if (!Number.isFinite(value)) {
    return { kind: "notANumber" };
  }
  if (field.minimum !== null && field.minimum !== undefined) {
    if (value < field.minimum) {
      return { kind: "belowMinimum", minimum: field.minimum };
    }
  }
  if (field.maximum !== null && field.maximum !== undefined) {
    if (value > field.maximum) {
      return { kind: "aboveMaximum", maximum: field.maximum };
    }
  }
  return null;
}

/** How many suggestions are listed at once, so the dialog stays in view. */
export const MAX_LISTED_SUGGESTIONS = 8;

/**
 * The suggestions to list for what is typed: those that start with it, then
 * those that hold it elsewhere, whatever the case. None once the text is one
 * of them exactly, since there is nothing left to complete.
 * @param {string[]} suggestions - The known values of the field.
 * @param {string} text - What the operator typed so far.
 * @returns {string[]} The suggestions to list, at most `MAX_LISTED_SUGGESTIONS`.
 */
export function matchingSuggestions(
  suggestions: string[],
  text: string,
): string[] {
  const typed = text.trim();
  if (suggestions.includes(typed)) {
    return [];
  }
  const wanted = typed.toLowerCase();
  const matches = suggestions.filter((suggestion) =>
    suggestion.toLowerCase().includes(wanted),
  );
  const isPrefixed = (suggestion: string) =>
    suggestion.toLowerCase().startsWith(wanted);
  return [
    ...matches.filter(isPrefixed),
    ...matches.filter((suggestion) => !isPrefixed(suggestion)),
  ].slice(0, MAX_LISTED_SUGGESTIONS);
}
