// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** A value every namespace holds, as the test project declared it. */
export interface NamespaceField {
  name: string;
  label: string;
  section: string;
  required: boolean;
  placeholder: string;
  hint: string;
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

/**
 * Send a namespace request; the server answers with every namespace.
 * @param {string} url - The route.
 * @param {RequestInit} init - The method and body.
 * @returns {Promise<NamespacesState>} The namespaces after the request.
 * @throws {Error} With the server's reason when it refuses.
 */
async function request(url: string, init?: RequestInit): Promise<NamespacesState> {
  const response = await fetch(url, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail;
    throw new Error(
      typeof detail === "string" ? detail : `Request failed (${response.status})`,
    );
  }
  return body as NamespacesState;
}

const withBody = (method: string, draft: NamespaceDraft): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(draft),
});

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
