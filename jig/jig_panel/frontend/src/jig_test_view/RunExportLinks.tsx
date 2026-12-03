// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import * as React from "react";
import { FileText, FolderArchive } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { isExportableRun, runArchiveUrl, runReportUrl } from "@/lib/runExport";

interface RunExportLinksProps {
  runId: string;
}

/**
 * Downloads of a finished run: its PDF report and its data as a zip archive.
 *
 * Plain links, so the browser saves the file under the name the server gives
 * it and shows its own download progress.
 *
 * @param {RunExportLinksProps} props - The run.
 * @returns {React.ReactElement | null} The links, nothing for a run that cannot be exported.
 */
export function RunExportLinks(
  props: Readonly<RunExportLinksProps>,
): React.ReactElement | null {
  const { t } = useTranslation();
  if (!isExportableRun(props.runId)) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size="sm">
        <a href={runReportUrl(props.runId)} download>
          <FileText aria-hidden="true" />
          {t("history.exportReport")}
        </a>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={runArchiveUrl(props.runId)} download>
          <FolderArchive aria-hidden="true" />
          {t("history.exportData")}
        </a>
      </Button>
    </div>
  );
}

export default RunExportLinks;
