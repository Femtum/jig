// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** A measurement of a case, as `jig.set_case_measurement` stores it. */
export interface Measurement {
  name?: string;
  result?: boolean;
  type: string;
  value: number | string;
  unit?: string;
  comparison_value?: number | string;
  operation?: string;
  lower_limit?: number;
  upper_limit?: number;
  /** Absent in a run document older than the flag: shown. */
  is_shown_in_panel?: boolean;
}

/**
 * The measurements a case shows as tags: the test may hide one, but never
 * a failed one, so a failure stays in sight.
 * @param {Measurement[]} measurements - Every measurement of the case.
 * @returns {Measurement[]} Those the panel draws, in their order.
 */
export const panelMeasurements = (
  measurements: Measurement[],
): Measurement[] =>
  measurements.filter(
    (measurement) =>
      measurement.is_shown_in_panel !== false || measurement.result === false,
  );
