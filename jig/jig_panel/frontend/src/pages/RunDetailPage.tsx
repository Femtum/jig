// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { useParams } from "react-router";
import { useTranslation } from "react-i18next";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RunExportLinks } from "@/jig_test_view/RunExportLinks";
import { useRunDocument } from "@/hooks/useRunDocument";
import type { StorageRow } from "@/hooks/useStorageData";
import SuiteList from "@/jig_test_view/SuiteList";
import { usePanel } from "@/panel/PanelContext";

/**
 * Read-only detail view for one past run, nested under the results page.
 */
export function RunDetailPage(): React.ReactElement {
  const { t } = useTranslation();
  const { runId } = useParams();
  const { rows } = usePanel();

  const selectedRow = runId ? rows.find((row) => row.id === runId) : undefined;

  if (!selectedRow) {
    return <RunDetailMessage text={t("history.unknownRun")} />;
  }
  return <RunDetail row={selectedRow} />;
}

function RunDetailMessage(props: Readonly<{ text: string }>): React.ReactElement {
  return (
    <Card className="py-4">
      <CardContent className="px-4">
        <p className="text-sm text-muted-foreground">{props.text}</p>
      </CardContent>
    </Card>
  );
}

function RunDetail(props: Readonly<{ row: StorageRow }>): React.ReactElement {
  const { t } = useTranslation();
  const { appConfig, manualCollectMode } = usePanel();
  const runDocument = useRunDocument(props.row);
  const runId = props.row.id;

  if (runDocument.state === "loading") {
    return <RunDetailMessage text={t("history.loadingRun")} />;
  }
  if (runDocument.state === "error") {
    return (
      <RunDetailMessage
        text={t("history.unreadableRun", { reason: runDocument.error.message })}
      />
    );
  }
  const selectedHistoryRow = runDocument.run;

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-4">
        <CardTitle className="text-base">{t("history.detailTitle")}</CardTitle>
        <RunExportLinks runId={runId} />
      </CardHeader>
      <CardContent className="px-4">
        <SuiteList
          db_state={selectedHistoryRow}
          defaultClose={true}
          selectionSupported={false}
          selectedTests={[]}
          currentTestConfig={appConfig?.current_test_config}
          projectName={appConfig?.tests_name}
          configurationNames={appConfig?.test_configs?.map(
            (configuration) => configuration.name,
          )}
          measurementDisplay={appConfig?.frontend?.measurement_display}
          manualCollectMode={manualCollectMode}
        />
      </CardContent>
    </Card>
  );
}

export default RunDetailPage;
