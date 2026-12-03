// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/**
 * Whether a run can be exported: only a finished run kept in JSON storage,
 * which is stored under the millisecond it ended at. The run in progress is
 * stored under the panel's address, and a CouchDB report under a UUID.
 * @param {string} runId - The id of the run.
 * @returns {boolean} True for a finished run of JSON storage.
 */
export const isExportableRun = (runId: string): boolean => /^\d+$/.test(runId);

/**
 * Where the PDF report of a run is downloaded from.
 * @param {string} runId - The id of the run.
 * @returns {string} The address.
 */
export const runReportUrl = (runId: string): string =>
  `/api/runs/${encodeURIComponent(runId)}/report.pdf`;

/**
 * Where the data archive of a run is downloaded from.
 * @param {string} runId - The id of the run.
 * @returns {string} The address.
 */
export const runArchiveUrl = (runId: string): string =>
  `/api/runs/${encodeURIComponent(runId)}/export.zip`;
