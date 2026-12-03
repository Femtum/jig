// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { Check, ChevronsUpDown, Plus, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  NO_NAMESPACES,
  createNamespace,
  currentNamespace,
  deleteNamespace,
  fetchNamespaces,
  selectNamespace,
  updateNamespace,
  type NamespaceDraft,
  type NamespacesState,
} from "@/lib/namespaces";

import { NamespaceDialog } from "./NamespaceDialog";

interface NamespaceSwitcherProps {
  /** True while a run is going: its namespace was fixed when it started. */
  isDisabled: boolean;
}

/** Which namespace the form is open on; `null` for a new one. */
type FormTarget = { id: string } | null;

/**
 * The namespace runs are started in, at the top left of the panel: its name,
 * a menu to pick another or create one, and a gear to edit it.
 *
 * Renders nothing when the test project does not use namespaces.
 *
 * @param {NamespaceSwitcherProps} props - Whether a run is going.
 * @returns {React.ReactElement | null} The switcher.
 */
export function NamespaceSwitcher(
  props: Readonly<NamespaceSwitcherProps>,
): React.ReactElement | null {
  const { t } = useTranslation();
  const [state, setState] = React.useState<NamespacesState>(NO_NAMESPACES);
  const [form, setForm] = React.useState<{ target: FormTarget } | null>(null);

  React.useEffect(() => {
    let isStale = false;
    fetchNamespaces()
      .then((loaded) => {
        if (!isStale) {
          setState(loaded);
        }
      })
      .catch((failure) => console.error("Loading namespaces failed:", failure));
    return () => {
      isStale = true;
    };
  }, []);

  if (!state.enabled) {
    return null;
  }

  const current = currentNamespace(state);
  const edited = form?.target
    ? state.namespaces.find((namespace) => namespace.id === form.target?.id)
    : undefined;

  const pick = (id: string) => {
    selectNamespace(id)
      .then(setState)
      .catch((failure) => console.error("Picking a namespace failed:", failure));
  };

  const save = async (draft: NamespaceDraft) => {
    setState(
      edited ? await updateNamespace(edited.id, draft) : await createNamespace(draft),
    );
  };

  const remove = async () => {
    if (edited) {
      setState(await deleteNamespace(edited.id));
    }
  };

  return (
    <div className="flex items-center gap-0.5">
      {current ? (
        <span
          className="max-w-44 truncate px-1 text-sm font-semibold"
          title={current.name}
        >
          {current.name}
        </span>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={props.isDisabled}
          onClick={() => setForm({ target: null })}
        >
          <Plus aria-hidden="true" />
          {t("namespace.new")}
        </Button>
      )}

      {current && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("namespace.switch")}
                disabled={props.isDisabled}
              >
                <ChevronsUpDown aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-52">
              {state.namespaces.map((namespace) => (
                <DropdownMenuItem
                  key={namespace.id}
                  onSelect={() => pick(namespace.id)}
                >
                  <span className="min-w-0 flex-1 truncate">{namespace.name}</span>
                  {namespace.id === state.current_id && (
                    <Check aria-hidden="true" className="size-4" />
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setForm({ target: null })}>
                <Plus aria-hidden="true" />
                {t("namespace.new")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("namespace.edit")}
            disabled={props.isDisabled}
            onClick={() => setForm({ target: { id: current.id } })}
          >
            <Settings aria-hidden="true" />
          </Button>
        </>
      )}

      <NamespaceDialog
        isOpen={form !== null}
        fields={state.fields}
        namespace={edited}
        onSave={save}
        onDelete={remove}
        onClose={() => setForm(null)}
      />
    </div>
  );
}

export default NamespaceSwitcher;
