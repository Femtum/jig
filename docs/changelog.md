# Changelog

Versions follow [Semantic Versioning](https://semver.org/): `<major>.<minor>.<patch>`.

## Unreleased

* A case can **show how far it is through a long task**:
  `bar = jig.ProgressBar("Frames acquired", total=400)`, then
  `bar.update(done)` from the loop. The panel draws a bar and the count,
  `213 / 400`, in the row of the case and in the docked step panel, while the
  case runs. Until now a case that worked for minutes looked the same as one
  that had hung: the only progress was the share of cases done in the run.
  The bar is in the live state only, not in the run document, the PDF report
  or the control log: once the case is over, how far it was tells nothing its
  result does not. `update` can be called for every item of a fast loop. It
  writes twice a second at most, the rate the panel reads at, so that saving
  the state does not slow what is being measured; the last item is always
  written. The bar counts items and gives no time left, which would be a guess.
* A **text field of a form can suggest known values**:
  `TextField(..., suggestions=["LZ-1", "LZ-2"])`. The panel lists those that
  hold what is typed, eight at most, and the operator picks one with the
  mouse or the arrows; any other text is still accepted, which is what a
  `ChoiceField` cannot do. Enter on a highlighted suggestion fills the field
  without confirming the form. A native `datalist` was not used: each browser
  decides whether that Enter also reaches the page, and a half-typed value
  could have been confirmed. A field without suggestions is unchanged.
* A **chart opened in full screen sits beside the step panel** instead of
  under it. The full-screen view was laid out on the whole window, below the
  docked panel: the panel hid the right of the chart, its close button with
  it, while the buttons of the chart in the page showed through. It now
  takes the room left of the panel, and the whole window once the panel is
  hidden; when a step comes and the panel opens again, the chart narrows to
  stay beside it. The panel stays reachable meanwhile: a step that arrives
  is in sight and takes the keyboard, and "Stop the run" can be pressed,
  without closing the chart.
* A **measurement can be kept out of the panel**:
  `NumericMeasurement(..., is_shown_in_panel=False)`, and the same for
  `StringMeasurement`. The case view draws no tag for it, but the run
  document, the storage, the PDF report and the run archive keep it as any
  other, so its values can still be trended. A hidden measurement that fails
  is drawn all the same, as the red tag of any failed measurement: hiding a
  failure would defeat the test. A case that tells its result in a sentence
  or a chart can now keep its judged numbers without a wall of tags. Until
  now every measurement was a tag, and the only switch was
  `measurement_display` in `jig.toml`, which hides those of every test and
  still does. The flag defaults to `True`: existing tests are unchanged.
* With JSON storage the panel **no longer downloads every stored run again
  and again**. It polled the finished runs every 5 s, each whole, charts
  included: with runs that store oscilloscope traces, several megabytes per
  poll, growing with every run. It also read the run in progress twice a
  second even when nothing had changed. Now the history list gets a summary
  of each run (name, status, times, serial number) and a run's document is
  fetched when it is opened. Both polls send back the tag (`ETag`) of what
  the panel holds, and the server answers 304, with no body, while none of
  their files changed. `GET /api/json_data/{id}` gives one stored document.
  The documents stored are unchanged; CouchDB storage works as before.
* The **step panel stays open from one step to the next**: once a run has
  asked the operator something, the panel stays docked until the run ends.
  Between two steps it names the case at work, with nothing to answer, and
  the next step takes its place there, shown from its top. Hidden while the
  test works, the panel comes back by itself when a step waits. Until now
  the panel closed when a step was answered and opened again for the next
  one half a second later: the page beside it jumped twice per step, and
  the panel forgot that its list of steps was unfolded. A run that asks
  nothing still never opens the panel.
* A **form can take photos**: `PhotoField` puts the photo buttons and the
  phone QR code of `PhotoWidget` among the fields of a `FormWidget`, and
  `run_dialog_box` returns its stored photos with the other values. Until
  now a step that asked for ticks and photos took two dialogs, one after the
  other.
* A **chart keeps the zoom** the operator set, in the page and full screen.
  The panel reads the run again twice a second and handed Plotly a new
  figure each time: every chart was redrawn at each reading, back to its
  whole range within half a second of a zoom. A chart is now redrawn only
  when what it draws changes, and keeps its view as long as its points are
  the same, under another width for instance. The chart of another run
  starts from its whole range, and a double click still brings it back.
* `run_dialog_box` takes an empty `dialog_text` when the dialog has a
  `title_bar`: a step whose title says it all no longer repeats it as text.
* A namespace value can be a **choice listed by the test project**:
  `options_module` in `[[namespaces.fields]]` names a Python module that
  prints the choices, given the values typed so far (`options_depend_on`).
  Jig runs it as it runs the tests and the panel shows a list instead of an
  input. Until now every value of a namespace was typed by hand.
  `POST /api/namespaces/fields/{name}/options` asks for the list. The form
  asks again when a value the choices depend on changes, and shows the
  project's reason when it cannot list them.
* Add **run options**: a test project declares in `jig.toml`
  (`[[run_options]]`) choices the operator makes in the panel, for instance
  where the results of a run are kept. The choice is kept on the stand, in
  `<storage_path>/run_options.json`, so every device showing the panel sees
  the same one, and is handed to each run as the start argument
  `option.<name>`. Until now a test could only receive such a choice through
  a dialog at each run, or a start argument typed on the command line.
  `GET /api/run-options` lists them, `PUT /api/run-options/{name}` picks one.
  Each option is a group of buttons in the bar of the panel, beside the
  namespace, locked while a run is going.
* Add the **form** dialog widget: `FormWidget` shows several fields in one
  dialog, each prefilled with its default, and `run_dialog_box` returns one
  dictionary with every value converted by its field. Fields are
  `NumberField` (unit, minimum, maximum), `TextField`, `ChoiceField`
  (drop-down) and `BooleanField` (checkbox). The panel validates each field
  as the operator types and shows the error under the field concerned; the
  Python field applies the same rules when it converts the answer, and a
  value it refuses raises `FormAnswerError`. Until now a test needing three
  settings had to open three dialogs in a row, and the operator could not
  leave a field empty to keep a default: the panel refused an empty input.
* Add per-series styling to charts: `Chart.add_series(..., style=SeriesStyle(...))`
  chooses the mode (`SeriesMode`: lines, markers or both), colour, marker
  symbol and size (`MarkerSymbol`), line dash and width (`LineDash`),
  opacity and legend visibility, a hover text per point, and a value per
  point drawn with a colour scale and a titled colour bar (`color_values`,
  `colorbar_title`). A series without a style is drawn exactly as before.
* Allow `None` inside a chart series: the line breaks there, so one series
  can hold several disjoint segments (a field of displacement vectors, for
  instance) with a single legend entry.
* Add `Chart.equal_aspect`: one unit of X is drawn as long as one unit of Y,
  for charts of positions on a surface rather than of a quantity over another.
* Widgets serialise through `IWidget.to_dict()` and charts through
  `Chart.to_dict()`, so a widget may keep attributes that do not reach the
  run document, and a chart with styles is stored as plain JSON.
* Lay a chart out from the width it has and the data it shows. The plot was
  sized from a width the table measured for its data column, stale or zero
  when the chart mounted and then floored to 250 px, at a fixed height of
  300 px, with the legend drawn over the plot area and the title clipped: a
  map of the screen came out as a small square under its legend. The chart
  now follows its own container's width, a chart on equal axes takes the
  height of its data, the legend sits under the axes in room of its own, and
  a long title wraps to the width. The fullscreen view is framed the same way
  at the size of the dialog.
* List the modules of a lone section directly: when every module of the tests
  list sits in one section, its header is left out, since it tells nothing
  apart and was one more level to open. The modules keep their section.
* Title a run by what was run: under a test configuration a run is named
  "<project> <configuration>", which read as one long heading. The
  configuration now heads the tests list, with the project in small above
  it, and the "Stand name" tag is left out when the stand has no name. The
  words "Jig Operator Panel" beside the logo are dropped from the header.
* Add **namespaces**: named sets of values, declared by the test project in
  `jig.toml` (`[namespaces]`), created, edited, deleted and picked at the top
  left of the panel, and handed to every run as `namespace.*` start
  arguments. Until now a value that changes with the machine under test, its
  address for instance, had to be exported in the environment before the
  panel was started, or committed. Kept in `<storage_path>/namespaces.json`
  on the stand. See [Namespaces](./documentation/jig_panel.md#namespaces).
* Export a finished run from its page under **Results**: a **PDF report**
  (identity, summary, then each case with its failure, messages, measurements
  against limits, chart and photos) and its **data as a zip archive**, one
  folder per module and per case in run order, with the measurements and the
  chart of each case as CSV. Until now a run could only be read in the panel
  that stored it. For JSON storage; the report is built on the server with
  `fpdf2`, a new dependency, and DejaVu Sans, shipped with Jig. See
  [Exporting a run](./documentation/jig_panel.md#exporting-a-run).
* Redraw the test configuration chooser in the look of the rest of the panel:
  a light dialog with one row per configuration, its description under its
  name, and the current one marked. It was a dark dialog of fixed-width blue
  buttons, left from the panel's earlier look, that cut long descriptions.
  Choosing, switching and the rule that it cannot be dismissed before a
  configuration is chosen are unchanged.
* A `module_section` marker argument that is not a string raises `TypeError`
  from `NodeInfo` instead of `ValueError`. The run stops at collection with
  the same message and exit code as before; only code that built a `NodeInfo`
  itself and caught `ValueError` for that case sees a difference.

## 1.0.2

* Commit the operator panel's `yarn.lock` in the Yarn 4 format. It was still a
  Yarn 1 lockfile while `package.json` pins Yarn 4, so building the panel had
  to rewrite it - which yarn refuses whenever `CI` is set. Installing the
  package from a pipeline failed on that rewrite. Regenerating the lockfile
  also drops the requirements it had kept from an older dependency set.

## 1.0.1

* Bundle the operator panel in every distribution, not only in the sdist. A
  wheel built straight from a checkout - what `pip install git+https://...`
  does - shipped no frontend at all, and the panel refused to start. The
  frontend build now runs through corepack against the yarn version pinned in
  `package.json`, so it no longer depends on whichever yarn is installed.

## 1.0.0

* Publish to PyPI as `pytest-jig`: `pip install pytest-jig`. The `jig` name was
  already taken on PyPI by an unrelated project. The import name and the `jig`
  command are unchanged.
* Quiet the panel launch: `jig run` (and `poetry run example <name>`) now print
  only the operator panel address. The startup test collection output is logged
  instead of being written to the console, and a failing collection is reported
  as an error. Pass `--verbose` to restore the previous output, or set
  `JIG_LOG_LEVEL` (`warning` by default, `debug` for the most detailed output).
* Add recursive **sections** for grouping test modules in the operator panel.
  Sections are derived from subdirectories under the tests root, or set
  explicitly with `@pytest.mark.module_section(...)`. Each section header has
  its own **Run** button. Module ids are now path-based
  (`autofocus/test_1` instead of `test_1`) so same-named files in different
  directories no longer collide; use `--import-mode=importlib` for such
  layouts. See `examples/full_capabilities`.
* Add client-side routing in the operator panel: `/` for all tests,
  `/group/<section>` for a single section run, and `/results` (with
  `/results/<runId>` detail) for history. The backend falls back to
  `index.html` for non-API paths so deep links and refresh work.
* Add a per-module **Run** button and move **Run all** / **Stop** into the
  top nav (the bottom progress footer is removed). The
  `full_capabilities` example gains autofocus operator prompts and a
  `prompts/` section covering every dialog and operator-message type.

## 0.25.2

* Fix StandCloud api key reading from .env
  [[PR-290](https://github.com/everypinio/jig/pull/290)],
  [[PR-292](https://github.com/everypinio/jig/pull/290)]

## 0.25.0

* Add an .env file with the option to specify the StandCloud API key.
  [[PR-288](https://github.com/everypinio/jig/pull/288)]
* Fix the width of the operator panel if there is no test history.
  [[PR-287](https://github.com/everypinio/jig/pull/287)]
* Add the optional `auto_scroll` flag under `[frontend]` for operator-panel
  auto-scroll and auto-expand of the currently running case. Default is `false`,
  so existing fixtures see no behavior change.
  [[PR-282](https://github.com/everypinio/jig/pull/282)]

## 0.24.0

* Add test history view to the operator panel.
  Operators can browse previous test run results, including status, start time,
  serial number, and per-test details. The feature is disabled by default and can
  be enabled via `test_history = true` in `[frontend]` of `jig.toml`.
  Both CouchDB and JSON storage backends are supported.
  [[PR-281](https://github.com/everypinio/jig/pull/281)],
  [[PR-284](https://github.com/everypinio/jig/pull/284)]
* Add the reports storage status menu to the operator panel.
  The menu shows **StandCloud** and the active local storage backend,
  provides storage diagnostic links, and can block UI test start when
  the configured **CouchDB** instance is unavailable.
  [[PR-276](https://github.com/everypinio/jig/pull/276)]
* Add `frontend.reports_storage_menu` settings to show or disable
  **StandCloud** checks in the reports storage menu.
  [[PR-276](https://github.com/everypinio/jig/pull/276)]


## 0.23.1

* Update the **StandCloud** default address.
  [[PR-270](https://github.com/everypinio/jig/pull/270)]

## 0.23.0

* Fix the `current_test_config` using.
  [[PR-271](https://github.com/everypinio/jig/pull/271)]
* Fix the reuse of the dialog box in a single test.
  [[PR-268](https://github.com/everypinio/jig/pull/268)],
  [[ISSUE-266](https://github.com/everypinio/jig/issues/266)]
* Fix CouchDB initialization process.
  [[PR-267](https://github.com/everypinio/jig/pull/267)]
* Reduce in the size of the test report.
  [[PR-264](https://github.com/everypinio/jig/pull/264)],
  [[PR-265](https://github.com/everypinio/jig/pull/265)]

## 0.22.1

* Add the `--jig-config-file` to the pytest plugin. 
  This feature enables tests to be run in a folder that is different 
  to the one containing the jig.toml file.
  [[PR-259](https://github.com/everypinio/jig/pull/259)]

## 0.22.0

* Add the `get_jig_function` to retrieve the current configuration from the **jig.toml**.
  [[PR-257](https://github.com/everypinio/jig/pull/257)]
* Add support for custom fields to the jig.toml file.
  [[PR-257](https://github.com/everypinio/jig/pull/257)]

## 0.21.1

* Fix double encoding in the dialog boxes.
  [[PR-255](https://github.com/everypinio/jig/pull/255)]

## 0.21.0

* Add the ability to change the text for buttons in dialog boxes.
  [[PR-253](https://github.com/everypinio/jig/pull/253)]

## 0.20.1

* Add the `--version` option to jig call.
  [[PR-251](https://github.com/everypinio/jig/pull/251)]
* Update some dependencies to their latest versions to improve overall system security.
  [[PR-251](https://github.com/everypinio/jig/pull/251)]

## 0.20.0

* Add JSON file storage support as alternative to CouchDB.
  [[PR-239](https://github.com/everypinio/jig/pull/239)]

## 0.19.1

* Add a `stop_time` validator function. If a case or module has a start time,
  it must also have a stop time.
  [[PR-237](https://github.com/everypinio/jig/pull/237)]
* Add a "Manual mode" string to the tests name if the `manual_collect` 
  setting in the **jig.toml** file is set to `true`. 
  [[PR-237](https://github.com/everypinio/jig/pull/237)]
* Add a Czech translation of the operator panel.
  [[PR-236](https://github.com/everypinio/jig/pull/236)]

## 0.19.0

* Add manual test selection mode allowing users to choose specific 
  tests to run via UI checkboxes.
  [[PR-224](https://github.com/everypinio/jig/pull/224)]
* Add multiple test plan configurations.
  [[PR-225](https://github.com/everypinio/jig/pull/225)]

## 0.18.3

* Add support for pytest 9.
  [[PR-233](https://github.com/everypinio/jig/pull/233)]

## 0.18.2

* Add support for working with macOS.
  [[PR-231](https://github.com/everypinio/jig/pull/231)]

## 0.18.1

* Expand the log for the StandCloud data synchronization process.
  [[PR-228](https://github.com/everypinio/jig/pull/228)]

## 0.18.0

* Add a mechanism to automatically synchronize test data with the StandCloud platform.
  [[PR-205](https://github.com/everypinio/jig/pull/205)]
* Add an authorization mechanism to StandCloud via API keys.
  [[PR-205](https://github.com/everypinio/jig/pull/205)]
* Enhance measurement display with mathematical interval notation and proper bracket handling.
  [[PR-226](https://github.com/everypinio/jig/pull/226)]
* Add measurement display functionality to operator panel showing numeric and string measurements with name-value-unit formatting.
  [[PR-223](https://github.com/everypinio/jig/pull/223)]

## 0.17.1

* Fix issue where when using a large button, it overlaps the content.
  [[PR-219](https://github.com/everypinio/jig/pull/219)]

## 0.17.0

* Add a named volume to the **docker-compose.yaml** generator.
  [[PR-216](https://github.com/everypinio/jig/pull/216)]
* Add database updating after the alert has been called.
  [[PR-211](https://github.com/everypinio/jig/pull/211)]
* Add a handler for JSON objects that cannot be serialized for the database.
  [[PR-211](https://github.com/everypinio/jig/pull/211)]
* Add `sound_on` configuration option to the frontend settings for enabling/disabling test completion sound notifications.
  [[PR-208](https://github.com/everypinio/jig/pull/208)]
* Add pass/fail button functionality to dialog boxes for manual test verification.
  [[PR-207](https://github.com/everypinio/jig/pull/207)]
* Add configurable full-size start/stop button for the operator panel with full-size layout option.
  [[PR-206](https://github.com/everypinio/jig/pull/206)]
* Add configurable modal result windows that display test completion status (PASS/FAIL/STOP)
  with auto-dismiss functionality and enhanced keyboard interaction handling.
  [[PR-204](https://github.com/everypinio/jig/pull/204)]
* Exclude the `Skipped` status from the `caused_dut_failure_id` reason.
  [[PR-202](https://github.com/everypinio/jig/pull/202)]

## 0.16.0

* Add error code cleanup in the `attempts`.
  [[PR-200](https://github.com/everypinio/jig/pull/200)]
* Add an event handler for the inability to collect tests and the
  absence of a database launch.
  [[PR-200](https://github.com/everypinio/jig/pull/200)]
* Add **unknown** values in the `StandCloudLoader` class.
  [[PR-200](https://github.com/everypinio/jig/pull/200)]
* Add the type `None` to info field in the `Dut`, `SubUnit`, `Instrument`,
  and `TestStand` tables.
  [[PR-200](https://github.com/everypinio/jig/pull/200)]
* Add `serial_number` and `part_number` to the **Instrument** table.
  [[PR-200](https://github.com/everypinio/jig/pull/200)]
* Update js packages.
  [[PR-197](https://github.com/everypinio/jig/pull/197)]
* Add the charts view to the Jig operator panel.
  [[PR-186](https://github.com/everypinio/jig/pull/186)]
* Added storage of the operator message state to avoid reopening the window after closing.
  [[PR-190](https://github.com/everypinio/jig/pull/190)]
* Change the database and interface synchronization mechanism.
  The **statestore** and **runstore** databases can contain multiple documents,
  which are defined by the frontend host name and port.
  The **current** document is no longer being created.
  The name of the document in the database consists of the
  host name and port for the frontend, as described in the **jig.toml** file.
  [[PR-187](https://github.com/everypinio/jig/pull/187)]
* Simplify the process of working with multiple **Jig** instances by
  using a single **CouchDB** instance instead of multiple instances.
  [[PR-187](https://github.com/everypinio/jig/pull/187)]

## 0.15.2

* Change the logic of the test case attempts.
  The test case fields (msg, assertion_message, chart, measurements, and artifact)
  are now cleared when the test case passes on the second or subsequent attempt.
  The error code is now cleared when a test case passes on the second or subsequent attempt.
  [[PR-192](https://github.com/everypinio/jig/pull/192)]

## 0.15.1

* Remove the `datetime` type from the info fields in all tables.
  [[PR-188](https://github.com/everypinio/jig/pull/188)]

## 0.15.0

* Remove `tests_dir` variable from **jig.toml**. 
  [[PR-182](https://github.com/everypinio/jig/pull/182)]
* Add check for message presence in set_operator_message.
  [[PR-180](https://github.com/everypinio/jig/pull/180)]
* Add the `ErrorCode` class.
  [[PR-180](https://github.com/everypinio/jig/pull/180)]
* Add the ability to store charts (data series) in the database.
  Add `set_case_chart` function and `Chart` class.
  [[PR-179](https://github.com/everypinio/jig/pull/179)]
* Add arguments for `jig start`.
  [[PR-175](https://github.com/everypinio/jig/pull/175)]
* Add numeric and string measurements: `set_case_measurement` function and
  `NumericMeasurement` and `StringMeasurement` classes.
  [[PR-177](https://github.com/everypinio/jig/pull/177)]
* Update database schema by **SubUnit** table.
  [[PR-174](https://github.com/everypinio/jig/pull/174)]
* Add `set_dut_sub_unit` function.
  [[PR-174](https://github.com/everypinio/jig/pull/174)]
* Add markers `case_group` and `module_group`.
  [[PR-173](https://github.com/everypinio/jig/pull/173)]
* Add functions: `set_user_name`, `set_batch_serial_number`, `set_stand_revision`, `set_instrument`
  `set_process_name`, `set_process_number`, `set_process_info`, `set_dut_name`, `set_dut_type`,
  `set_dut_revision`, `set_stand_info`.
  [[PR-172](https://github.com/everypinio/jig/pull/172)]
* Change `DuplicateSerialNumberError` and `DuplicatePartNumberError` to `DuplicateParameterError`.
  [[PR-172](https://github.com/everypinio/jig/pull/172)]
* Update database schema by some tables: **Process**, **Instrument**, **NumericMeasurement**.
  [[PR-162](https://github.com/everypinio/jig/pull/162)]
* Update database schema by some fields: **user**, **batch_serial_number**, **caused_dut_failure_id**, **error_code**
  **process**, **revision**, **instruments**, **group**, **measurements**.
  [[PR-162](https://github.com/everypinio/jig/pull/162)]
* Add the `caused_dut_failure_id` logic to the filling process.
  [[PR-162](https://github.com/everypinio/jig/pull/162)]

## 0.14.0

* Add status display in words depending on the testing status.
  [[PR-165](https://github.com/everypinio/jig/pull/165)]
* Add a timeout to the `load` function of the `StandCloudLoader` class.
  [[PR-166](https://github.com/everypinio/jig/pull/166)]
* Fix logic for processing spacebar pressing.
  [[PR-164](https://github.com/everypinio/jig/pull/164)]
* Fix the display of the module duration after the operator panel has been restarted.
  [[PR-163](https://github.com/everypinio/jig/pull/163)]
* Add the display of last test run duration.
  [[PR-163](https://github.com/everypinio/jig/pull/163)]
* Add the option to translate the Jig operator panel using ISO 639 language codes.
  [[PR-159](https://github.com/everypinio/jig/pull/159)]

## 0.13.0

* Change CI settings, add testing of tests on different versions of packages.
  [[PR-157](https://github.com/everypinio/jig/pull/157)]
* Add an alert to operator panel when the following are called not from tests:
  `set_message`, `set_case_artifact`, `set_module_artifact`, `run_dialog_box`,
  and `get_current_attempt`.
  [[PR-154](https://github.com/everypinio/jig/pull/154)]
* Update the status of the test case and module when the test stops.
  Only one case and one module receive the "stopped" status, while the rest are marked as "skipped."
  [[PR-154](https://github.com/everypinio/jig/pull/154)]
* Change **StandCloud** authorization process to OAuth2 Device Flow by
  [RFC8628](https://datatracker.ietf.org/doc/html/rfc8628).
  [[PR-152](https://github.com/everypinio/jig/pull/152)]

## 0.12.1

* Fix the situation in which the module and case stop times stop updating when the user stops the tests.
  [[PR-149](https://github.com/everypinio/jig/pull/149)]

## 0.12.0

* Update `test_run` **StandCloudReader** function.
  The `test_run` function provides access to 2 endpoints: `/test_run/{test_run_id}` and `/test_run`.
  [[PR-145](https://github.com/everypinio/jig/pull/145)]
* Update database scheme description.
  [[PR-140](https://github.com/everypinio/jig/pull/140)]
* Add test stand number by using `set_stand_number` function.
  [[PR-140](https://github.com/everypinio/jig/pull/140)]
* Add prohibition to run tests on the port if the port is busy.
  [[PR-136](https://github.com/everypinio/jig/pull/136)]
* Add marker **critical**.
  [[PR-135](https://github.com/everypinio/jig/pull/135)],
  [[PR-142](https://github.com/everypinio/jig/pull/142)],
  [[PR-143](https://github.com/everypinio/jig/pull/143)]
* Change dependency behaviour when a case or module name does not exist.
  Such a test or module will be executed.
  [[PR-130](https://github.com/everypinio/jig/pull/130)]
* Add the ability to add dependency from multiple tests.
  [[PR-130](https://github.com/everypinio/jig/pull/130)]
* Transfer frontend from CRA to Vite.
  [[PR-122](https://github.com/everypinio/jig/pull/122)]
* Remove bug with scrolling tests with operator messages.
  [[PR-122](https://github.com/everypinio/jig/pull/122)]
* Logging to **pytest.ini** is no longer configured during **Jig** project initialization by `jig init`.
  [[PR-122](https://github.com/everypinio/jig/pull/122)]

## 0.11.2

* Fix StandCloud login support in version 3.12+.
  [[PR-134](https://github.com/everypinio/jig/pull/134)]

## 0.11.1

* Change **StandCloud** URL for publish test report to `/test_report`.
  [[PR-131](https://github.com/everypinio/jig/pull/131)]
* Add `StandCloudReader` class for reading data from **StandCloud**.
  [[PR-131](https://github.com/everypinio/jig/pull/131)]
* Fix the behavior with empty module start time with skipped test.
  [[PR-131](https://github.com/everypinio/jig/pull/131)]
* Fix the behavior with empty module stop time with skipped test.
  [[PR-129](https://github.com/everypinio/jig/pull/129)]
* Add Stand info to Operator panel.
  [[PR-127](https://github.com/everypinio/jig/pull/127)]
* Add the `tests_name` field to **jig.toml**.
  The `tests_name` allows to name the test suite in the operator panel.
  [[PR-126](https://github.com/everypinio/jig/pull/126)]
* Add CLI commands: `jig start`, `jig stop` and `jig status`.
  [[PR-126](https://github.com/everypinio/jig/pull/126)]
* Change the StandCloud API address to `/jig/api`.
  [[PR-125](https://github.com/everypinio/jig/pull/125)]

## 0.11.0

* Remove the internal **Jig** socket on port 6525. Pytest plugin arguments `--jig-sh` and `--jig-sp`
  are left for backward compatibility with version below 0.10.1.
  [[PR-114](https://github.com/everypinio/jig/pull/114)]
* Add the ability to add HTML pages using `HTMLComponent` to dialog boxes and operator messages.
  [[PR-104](https://github.com/everypinio/jig/pull/104)]

## 0.10.1

* Fix **StandCloud** authorization process in Windows.
  [[PR-110](https://github.com/everypinio/jig/pull/110)]

## 0.10.0

* Add the `[stand_cloud]` section to the **jig.toml** configuration file.
  [[PR-85](https://github.com/everypinio/jig/pull/85)]
* Add the `StandCloudLoader` class to append the test result to the **StandCloud**.
  [[PR-85](https://github.com/everypinio/jig/pull/85)]
* Add support for **StandCloud** login and logout with `sc-login` and `sc-logout` commands.
  [[PR-85](https://github.com/everypinio/jig/pull/85)]
* Add **alert** field in **statestore** database.
  [[PR-85](https://github.com/everypinio/jig/pull/85)]
* Add alert to control panel by calling `set_alert` method in `JigPlugin`.
  [[PR-85](https://github.com/everypinio/jig/pull/85)]

## 0.9.0

* Add the ability to add images to operator messages like a dialog box.
  [[PR-95](https://github.com/everypinio/jig/pull/95)]
* Add non-blocking mode for operator message.
  [[PR-95](https://github.com/everypinio/jig/pull/95)]
* Add `clear_operator_message` function for closing operator message.
  [[PR-95](https://github.com/everypinio/jig/pull/95)]
* Add **font_size** parameter for operator message and dialog box text.
  [[PR-97](https://github.com/everypinio/jig/pull/97)]
* Add a 1 second pause between attempts in the `attempt` marker.
  [[PR-98](https://github.com/everypinio/jig/pull/98)]
* Fix an issue where operator messages and dialog boxes sometimes did not
  open before the browser page reloaded.
  [[PR-98](https://github.com/everypinio/jig/pull/98)]

## 0.8.0

* Modify API for dialog boxes with images.
  [[PR-84](https://github.com/everypinio/jig/pull/84)]
* Add the ability to add images to all widgets.
  [[PR-84](https://github.com/everypinio/jig/pull/84)]
* Add ability to add borders to images.
  [[PR-84](https://github.com/everypinio/jig/pull/84)]
* Fix timezone format using the **tzlocal** package.
  [[PR-79](https://github.com/everypinio/jig/pull/79)]
* Add ability to close `set_operator_message` with `Escape` button.
  [[PR-84](https://github.com/everypinio/jig/pull/84)]
* Fix skipped test case and module status. Now skipped test status is **skipped**, not **ready**.
  [[PR-77](https://github.com/everypinio/jig/pull/77)]
* Add an exception when entering the same selection items or step names in dialog boxes.
  [[PR-86](https://github.com/everypinio/jig/pull/86)]
* Add the ability to clear the **runstore** database before running jig
  using the the `--jig-clear-database` option of the **pytest-jig** plugin.
  [[PR-83](https://github.com/everypinio/jig/pull/83)]

## 0.7.0

* Add an **attempt** marker to indicate the number of attempts to run a test before it passes successfully.
  [[PR-65](https://github.com/everypinio/jig/pull/65)]
* Add a **get_current_attempt** method to get the current attempt number.
  [[PR-65](https://github.com/everypinio/jig/pull/65)]
* Add the ability to run multiple dialog boxes in a single test.
  [[PR-65](https://github.com/everypinio/jig/pull/65)]
* Fix the problem of freezing the dialog box in some test cases.
  [[PR-65](https://github.com/everypinio/jig/pull/65)]
* Add autofocus on dialog boxes (on the **Confirm** button or the first item in the list).
  [[PR-65](https://github.com/everypinio/jig/pull/65)]
* Remove the **progress** field from the **runstore** database.
  [[PR-66](https://github.com/everypinio/jig/pull/66)]
* Add the **hw_id** variable to the **test_stand** field in the database obtained from the stand computer.
  [[PR-67](https://github.com/everypinio/jig/pull/67)]
* Add the **location** variables to the **test_stand** field in the database.
  [[PR-66](https://github.com/everypinio/jig/pull/66)]
* Move the **timezone** and **driver** database variables to the **test_stand** field.
  [[PR-66](https://github.com/everypinio/jig/pull/66)]
* Add a schema version. The schema version is fixed to version 1.
  [[PR-66](https://github.com/everypinio/jig/pull/66)]
* Change **timezone** from two strings to one string.
  [[PR-69](https://github.com/everypinio/jig/pull/69)]
* Replace the **Flake8** linter with a **Ruff** linter.
  [[PR-58](https://github.com/everypinio/jig/pull/58)]

## 0.6.1

* Fix running tests with a simple `pytest` command.
  [[PR-60](https://github.com/everypinio/jig/pull/60)]

## 0.6.0

In Jig, the startup principle has changed compared to version 0.5.0 and lower.
The `jig-panel` command is no longer available.

The Jig project of version 0.6.0 or later must contain the file **jig.toml**.

* Add the ability to clear the **statestore** database before running jig
  using the the `--jig-clear-database` option of the **pytest-jig** plugin.
  [[PR-49](https://github.com/everypinio/jig/pull/49)]
* Add the **name** and **info** fields to **test_stand** in the database schema.
  [[PR-49](https://github.com/everypinio/jig/pull/49)]
* Add the **part_number** field to **dut** in the database schema.
  [[PR-49](https://github.com/everypinio/jig/pull/49)]
* Add the **attempt** field to the test case in the database schema.
  [[PR-54](https://github.com/everypinio/jig/pull/54)]
* Add `set_stand_name` and `set_dut_part_number` functions.
  [[PR-49](https://github.com/everypinio/jig/pull/49)]
* Add a jig template project using the `jig init` command.
  [[PR-44](https://github.com/everypinio/jig/pull/44)]
* Add a jig config .toml file - **jig.toml**.
  [[PR-44](https://github.com/everypinio/jig/pull/44)]
* Refactor **pytest-jig** plugin options.
  [[PR-44](https://github.com/everypinio/jig/pull/44)]
* Add CLI to jig as an entry point. The `jig-panel` command is no longer available.
  [[PR-44](https://github.com/everypinio/jig/pull/44)]
* Fix use of special characters in dialog boxes. ASCII symbols are passed from frontend to backend.
  [[PR-40](https://github.com/everypinio/jig/pull/40)]
* Fix status of stopped tests.
  [[PR-45](https://github.com/everypinio/jig/pull/45)]
* Fix progress bar for skipped tests. Progress bar fills to the end when tests are skipped.
  [[PR-43](https://github.com/everypinio/jig/pull/43)]
* Add report name generation when serial number is missing.
  [[PR-47](https://github.com/everypinio/jig/pull/47)]

## 0.5.1

* Add the ability to work with cloud couchdb via couchdb config.
  [[PR-51](https://github.com/everypinio/jig/pull/51)]

## 0.5.0

* Refactor dialog box API.
  [[PR-33](https://github.com/everypinio/jig/pull/33)]
* Add conda.yaml example.
  [[PR-32](https://github.com/everypinio/jig/pull/32)]
* Add .vscode folder.
  [[PR-32](https://github.com/everypinio/jig/pull/32)]
* Fix catching exceptions and displaying them in the operator panel.
  [[PR-32](https://github.com/everypinio/jig/pull/32)]
* Add dialog box with radiobutton, checkbox, image, multiple steps.
  [[PR-29](https://github.com/everypinio/jig/pull/29)]
  [[PR-31](https://github.com/everypinio/jig/pull/31)]
  [[PR-31](https://github.com/everypinio/jig/pull/31)]

## 0.4.0

* Add base dialog box, text input and numeric input.
  [[PR-24](https://github.com/everypinio/jig/pull/24)]
* Add dialog box invocation functionality.
  [[PR-25](https://github.com/everypinio/jig/pull/25)]
* Add a socket mechanism to transfer data from the uvicorn server to the pytest subprocess.
  [[PR-25](https://github.com/everypinio/jig/pull/25)]

## 0.3.0

* Add implementation of test dependencies without using third-party plugins.
  [[PR-15](https://github.com/everypinio/jig/pull/15)]
* Reduce the number of database calls.
  [[PR-12](https://github.com/everypinio/jig/pull/12)]
* Speed up test collection.
  [[PR-12](https://github.com/everypinio/jig/pull/12)]

## 0.2.0

* Add documentation page.
  [[PR-5](https://github.com/everypinio/jig/pull/5)]
* Remove the ability to access the `JigPlugin`.
  Users can now only register via the ini file.
  [[PR-6](https://github.com/everypinio/jig/pull/6)]

## 0.1.0

* Add pytest-jig and jig panel to the package.
  [[PR-1](https://github.com/everypinio/jig/pull/1)]
* Add frontend data synchronization via CouchDB data replication to PouchDB.
  [[PR-1](https://github.com/everypinio/jig/pull/1)]
* Add documentation.
  [[PR-1](https://github.com/everypinio/jig/pull/1)]
* CouchDB is the main database.
  [[PR-1](https://github.com/everypinio/jig/pull/1)]
