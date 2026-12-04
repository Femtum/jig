// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { Layers, Server, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  draftOf,
  fieldSections,
  isChoice,
  type Namespace,
  type NamespaceDraft,
  type NamespaceField,
} from "@/lib/namespaces";

import { NamespaceChoiceField } from "./NamespaceChoiceField";

interface NamespaceDialogProps {
  isOpen: boolean;
  fields: NamespaceField[];
  /** The namespace edited; undefined to create one. */
  namespace?: Namespace;
  /** Saves the draft; rejects with the reason when the server refuses it. */
  onSave: (draft: NamespaceDraft) => Promise<void>;
  /** Deletes the namespace edited; rejects with the reason on failure. */
  onDelete: () => Promise<void>;
  onClose: () => void;
}

const INPUT_CLASS =
  "h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/**
 * The form of a namespace: its name, then the values the project declared,
 * under their sections. Editing one also offers to delete it.
 *
 * @param {NamespaceDialogProps} props - The namespace and what to do with it.
 * @returns {React.ReactElement} The dialog.
 */
export function NamespaceDialog(
  props: Readonly<NamespaceDialogProps>,
): React.ReactElement {
  const { isOpen, namespace, onClose } = props;
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <NamespaceForm key={namespace?.id ?? ""} {...props} />
      </DialogContent>
    </Dialog>
  );
}

/**
 * What the dialog holds. It lives only while the dialog is open, so each
 * opening starts from the namespace as it is stored: a choice field can then
 * tell the values it opened on from the ones typed since.
 *
 * @param {NamespaceDialogProps} props - The namespace and what to do with it.
 * @returns {React.ReactElement} The title, the form and its buttons.
 */
function NamespaceForm(
  props: Readonly<NamespaceDialogProps>,
): React.ReactElement {
  const { t } = useTranslation();
  const { fields, namespace, onSave, onDelete, onClose } = props;
  const [draft, setDraft] = React.useState<NamespaceDraft>(() =>
    draftOf(fields, namespace),
  );
  const [problem, setProblem] = React.useState<string | null>(null);
  const [isBusy, setIsBusy] = React.useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = React.useState(false);
  const [uncheckedChoices, setUncheckedChoices] = React.useState<
    ReadonlySet<string>
  >(new Set());
  const isAwaitingChoices = uncheckedChoices.size > 0;

  const run = async (action: () => Promise<void>) => {
    setIsBusy(true);
    setProblem(null);
    try {
      await action();
      onClose();
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setIsBusy(false);
    }
  };

  const setValue = (name: string, value: string) =>
    setDraft((current) => ({
      ...current,
      values: { ...current.values, [name]: value },
    }));

  const setChoiceUnchecked = (name: string, isUnchecked: boolean) =>
    setUncheckedChoices((current) => {
      if (current.has(name) === isUnchecked) {
        return current;
      }
      const next = new Set(current);
      if (isUnchecked) {
        next.add(name);
      } else {
        next.delete(name);
      }
      return next;
    });

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    // Enter in a text field submits the form whatever the button's state.
    if (isAwaitingChoices) {
      return;
    }
    void run(() => onSave(draft));
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {namespace ? t("namespace.edit") : t("namespace.new")}
        </DialogTitle>
        <DialogDescription>{t("namespace.description")}</DialogDescription>
      </DialogHeader>

      {namespace && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-3 right-12 text-muted-foreground"
          aria-label={t("namespace.delete")}
          disabled={isBusy}
          onClick={() => setIsConfirmingDelete(true)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      )}

      <form className="flex flex-col gap-5" onSubmit={save}>
        <section className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 font-medium">
            <Layers aria-hidden="true" className="size-4" />
            {t("namespace.general")}
          </h3>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("namespace.name")}
            <input
              className={INPUT_CLASS}
              value={draft.name}
              autoFocus
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
            />
          </label>
        </section>

        {fieldSections(fields).map(({ section, fields: sectionFields }) => (
          <React.Fragment key={section}>
            <Separator />
            <section className="flex flex-col gap-3">
              <h3 className="flex items-center gap-2 font-medium">
                <Server aria-hidden="true" className="size-4" />
                {section || t("namespace.settings")}
              </h3>
              {sectionFields.map((field) =>
                isChoice(field) ? (
                  <NamespaceChoiceField
                    key={field.name}
                    field={field}
                    fields={fields}
                    values={draft.values}
                    className={INPUT_CLASS}
                    onChange={(value) => setValue(field.name, value)}
                    onUncheckedChange={(isUnchecked) =>
                      setChoiceUnchecked(field.name, isUnchecked)
                    }
                  />
                ) : (
                  <label
                    key={field.name}
                    className="flex flex-col gap-1.5 text-sm font-medium"
                  >
                    {field.label}
                    <input
                      className={INPUT_CLASS}
                      value={draft.values[field.name] ?? ""}
                      placeholder={field.placeholder || undefined}
                      onChange={(event) =>
                        setValue(field.name, event.target.value)
                      }
                    />
                    {field.hint && (
                      <span className="text-xs font-normal text-muted-foreground">
                        {field.hint}
                      </span>
                    )}
                  </label>
                ),
              )}
            </section>
          </React.Fragment>
        ))}

        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}

        {isConfirmingDelete ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
            <span className="mr-auto text-sm">
              {t("namespace.deleteQuestion")}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => setIsConfirmingDelete(false)}
            >
              {t("namespace.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBusy}
              onClick={() => void run(onDelete)}
            >
              {t("namespace.delete")}
            </Button>
          </div>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <Button type="submit" disabled={isBusy || isAwaitingChoices}>
              {t("namespace.save")}
            </Button>
            {namespace && (
              <span className="truncate font-mono text-xs text-muted-foreground/60">
                {namespace.id}
              </span>
            )}
          </div>
        )}
      </form>
    </>
  );
}

export default NamespaceDialog;
