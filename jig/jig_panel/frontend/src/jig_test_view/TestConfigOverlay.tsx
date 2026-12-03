// Copyright (c) 2025 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { Check, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface TestConfig {
  name: string;
  description?: string;
  file?: string;
}

interface TestConfigOverlayProps {
  isOpen: boolean;
  testConfigs: TestConfig[];
  currentConfig?: string;
  isTestRunning?: boolean;
  onSelect: (configName: string) => void;
  onClose?: () => void;
}

/**
 * The test configurations to choose from, one row each.
 *
 * It cannot be dismissed until a configuration is current: the panel has
 * nothing to list before one is chosen.
 */
const TestConfigOverlay: React.FC<TestConfigOverlayProps> = ({
  isOpen,
  testConfigs,
  currentConfig,
  isTestRunning = false,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation();
  const canClose = Boolean(currentConfig);

  const keepOpenUntilChosen = (event: Event) => {
    if (!canClose) {
      event.preventDefault();
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && canClose) {
          onClose?.();
        }
      }}
    >
      <DialogContent
        // Scrolls inside itself: with many configurations it would otherwise
        // run past the window, and it cannot be dismissed to reach the rest.
        className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto sm:max-w-md"
        showCloseButton={canClose}
        aria-describedby={undefined}
        onEscapeKeyDown={keepOpenUntilChosen}
        onInteractOutside={keepOpenUntilChosen}
      >
        <DialogHeader>
          <DialogTitle>{t("app.testConfigurationSelector")}</DialogTitle>
        </DialogHeader>

        {isTestRunning && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            Cannot change configuration while test is running
          </p>
        )}

        {testConfigs.length > 0 && (
          <div className="grid gap-2">
            {testConfigs.map((config) => {
              const isCurrent = config.name === currentConfig;
              return (
                <button
                  key={config.name}
                  type="button"
                  disabled={isTestRunning}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "group flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                    isCurrent && "border-primary bg-primary/5",
                  )}
                  onClick={() => onSelect(config.name)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{config.name}</span>
                    {config.description && (
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {config.description}
                      </span>
                    )}
                  </span>
                  {isCurrent ? (
                    <Check
                      aria-hidden="true"
                      className="size-5 shrink-0 text-primary"
                    />
                  ) : (
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {testConfigs.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            No test configurations available
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default TestConfigOverlay;
