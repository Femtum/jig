// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import { requestJson, withJsonBody } from "@/lib/panelRequest";

/** A value every namespace holds, as the test project declared it. */
export interface NamespaceField {
  name: string;
  label: string;
  section: string;
  required: boolean;
  placeholder: string;
  hint: string;
  /** The module of the project that lists the choices; empty for a typed value. */
  options_module: string;
  /** The other values the choices depend on. */
  options_depend_on: string[];
}

/** One choice of a namespace value: what is stored, and what is shown. */
export interface NamespaceFieldOption {
  value: string;
  label: string;
}

/** A named set of values, handed to each run started while it is current. */
export interface Namespace {
  id: string;
  name: string;
  values: Record<string, string>;
}

/** What the server knows of namespaces; `enabled` false when the project has none. */
export interface NamespacesState {
  enabled: boolean;
  fields: NamespaceField[];
  namespaces: Namespace[];
  current_id: string | null;
}

/** A namespace as the form holds it, before the server has checked it. */
export interface NamespaceDraft {
  name: string;
  values: Record<string, string>;
}

/** The fields shown under one heading of the form. */
export interface NamespaceFieldSection {
  section: string;
  fields: NamespaceField[];
}

export const NO_NAMESPACES: NamespacesState = {
  enabled: false,
  fields: [],
  namespaces: [],
  current_id: null,
};

const NAMESPACES_URL = "/api/namespaces";

/**
 * The namespace runs are started in.
 * @param {NamespacesState} state - What the server knows of namespaces.
 * @returns {Namespace | undefined} The current namespace, undefined when there is none.
 */
export const currentNamespace = (state: NamespacesState): Namespace | undefined =>
  state.namespaces.find((namespace) => namespace.id === state.current_id);

/**
 * Whether a value is picked from a list the project gives, rather than typed.
 *
 * A server older than this panel does not say; its values are typed.
 *
 * @param {NamespaceField} field - The value.
 * @returns {boolean} True for a choice.
 */
export const isChoice = (field: NamespaceField): boolean => Boolean(field.options_module);

/**
 * The values the choices of a field depend on that are still empty.
 * @param {NamespaceField} field - The choice.
 * @param {Record<string, string>} values - The values typed so far.
 * @returns {string[]} Their names, in the order the field declares them.
 */
export const missingDependencies = (
  field: NamespaceField,
  values: Record<string, string>,
): string[] => field.options_depend_on.filter((name) => !(values[name] ?? "").trim());

/**
 * The fields grouped under their section, sections in order of first appearance.
 * @param {NamespaceField[]} fields - The fields, in the order they were declared.
 * @returns {NamespaceFieldSection[]} One entry per section.
 */
export const fieldSections = (fields: NamespaceField[]): NamespaceFieldSection[] => {
  const sections: NamespaceFieldSection[] = [];
  for (const field of fields) {
    const known = sections.find((entry) => entry.section === field.section);
    if (known) {
      known.fields.push(field);
    } else {
      sections.push({ section: field.section, fields: [field] });
    }
  }
  return sections;
};

/**
 * The draft a form starts from: a namespace's values, or empty ones for a new one.
 * @param {NamespaceField[]} fields - The fields a namespace holds.
 * @param {Namespace | undefined} namespace - The namespace edited, undefined for a new one.
 * @returns {NamespaceDraft} A value, possibly empty, for every field.
 */
export const draftOf = (
  fields: NamespaceField[],
  namespace: Namespace | undefined,
): NamespaceDraft => ({
  name: namespace?.name ?? "",
  values: Object.fromEntries(
    fields.map((field) => [field.name, namespace?.values[field.name] ?? ""]),
  ),
});

const request = (url: string, init?: RequestInit): Promise<NamespacesState> =>
  requestJson<NamespacesState>(url, init);

const withBody = (method: string, draft: NamespaceDraft): RequestInit =>
  withJsonBody(method, draft);

export const fetchNamespaces = (): Promise<NamespacesState> => request(NAMESPACES_URL);

export const createNamespace = (draft: NamespaceDraft): Promise<NamespacesState> =>
  request(NAMESPACES_URL, withBody("POST", draft));

export const updateNamespace = (
  id: string,
  draft: NamespaceDraft,
): Promise<NamespacesState> =>
  request(`${NAMESPACES_URL}/${encodeURIComponent(id)}`, withBody("PUT", draft));

export const deleteNamespace = (id: string): Promise<NamespacesState> =>
  request(`${NAMESPACES_URL}/${encodeURIComponent(id)}`, { method: "DELETE" });

export const selectNamespace = (id: string): Promise<NamespacesState> =>
  request(`${NAMESPACES_URL}/${encodeURIComponent(id)}/select`, { method: "POST" });

/**
 * The choices of a value, as the test project lists them for the values typed so far.
 * @param {string} fieldName - The name of the value.
 * @param {Record<string, string>} values - The values typed so far.
 * @returns {Promise<NamespaceFieldOption[]>} The choices, in the project's order.
 * @throws {Error} With the project's reason when it cannot list them.
 */
export const fetchFieldOptions = async (
  fieldName: string,
  values: Record<string, string>,
): Promise<NamespaceFieldOption[]> => {
  const answer = await requestJson<{ options: NamespaceFieldOption[] }>(
    `${NAMESPACES_URL}/fields/${encodeURIComponent(fieldName)}/options`,
    withJsonBody("POST", { values }),
  );
  return answer.options;
};
