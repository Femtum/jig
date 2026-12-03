// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

/** The name of a run, as its page titles it. */
export interface RunTitle {
  /** What the page is headed with. */
  title: string;
  /** The test project, shown small above the title; null when the title is the project. */
  project: string | null;
}

/**
 * Split a run's name into the test project and what was run in it.
 *
 * A run under a test configuration is named "<project> <configuration>". Read
 * as one heading that is a long run of words; the configuration is what tells
 * runs apart, so it heads the page and the project sits above it.
 *
 * Only a configuration is split off. A name can carry other words after the
 * project, "Manual mode" for a run with manual collection and no
 * configuration, and those would make a poor heading on their own.
 *
 * @param {string} runName - The name the run was stored under.
 * @param {string | undefined} projectName - The `tests_name` of the project.
 * @param {readonly string[]} configurationNames - The test configurations of the project.
 * @returns {RunTitle} The title, and the project when a configuration follows it.
 */
export const runTitle = (
  runName: string,
  projectName: string | undefined,
  configurationNames: readonly string[] = [],
): RunTitle => {
  const prefix = projectName ? `${projectName} ` : null;
  const rest = prefix && runName.startsWith(prefix) ? runName.slice(prefix.length).trim() : "";
  const isUnderConfiguration = configurationNames.some(
    (name) => rest === name || rest.startsWith(`${name} `),
  );
  if (!projectName || !isUnderConfiguration) {
    return { title: runName, project: null };
  }
  return { title: rest, project: projectName };
};
