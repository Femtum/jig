# Jig config

**Jig** uses the `jig.toml` file for configuration.
The user can change the fields at creation by using [jig init](./cli.md#jig-init).

???+ note
    All **Jig** project must have `jig.toml` file.

## Minimal configuration file

```toml
title = "Jig TOML config"

[database]
user = "dev"
password = "dev"
host = "localhost"
port = 5984

[frontend]
host = "localhost"
port = 8000
```

## Full configuration file

```toml
title = "Jig TOML config"
tests_name = "My tests"
current_test_config = ""

[database]
storage_type = "couchdb"
user = "dev"
password = "dev"
host = "localhost"
port = 5984

[frontend]
host = "localhost"
port = 8000
language = "en"
full_size_button = false
sound_on = false
measurement_display = true
manual_collect = false
test_history = true
auto_scroll = false

[frontend.modal_result]
enable = false
auto_dismiss_pass = true
auto_dismiss_timeout = 5

[frontend.reports_storage_menu]
show_standcloud = true
check_standcloud = true

[stand_cloud]
address = "standcloud.everypin.io"
connection_only = true
autosync = true
autosync_timeout = 30
api-key = "1234567890"
```

## Configuration fields description

### common

Common settings.

#### title

Configuration file header.
The value is always `Jig TOML config`.

#### tests_name

Tests name. The user can change this value with the `jig init --tests-name` argument.

#### current_test_config

Tests file configuration name. 
An example of its use can be found on page [Multiple configs](./../examples/multiple_configs.md).

### database

Database settings.

#### storage_type

Storage type. The default is `couchdb`.

- `couchdb`: Stores test results and measurements in a CouchDB database. Requires a running CouchDB instance.
- `json`: Stores test results and measurements in local JSON files. No external database required. 

Files are stored in the `.jig` directory in the root of the project.
The user can change this value with the `jig init --storage-type` option.

#### storage_path

Path to the storage directory. The default is `.jig` in the root of the project.
The user can change this value in the jig.toml file using the `storage_path` option. 
Both relative and absolute paths are supported.

```toml
[database]
storage_type = "json"
storage_path = "result"
```

#### user

Database user name. The default is `dev`.
The user can change this value with the `jig init --database-user` option.

#### password

Database password. The default is `dev`.
The user can change this value with the `jig init --database-password` option.

#### host

Database host name. The default is `localhost`.
The user can change this value with the `jig init --database-host` option.

#### port

Database port number. The default is `5984`.
The user can change this value with the `jig init --database-port` option.

### frontend

Frontend (operator panel) settings.

#### host

Operator panel host name. The default is `localhost`.
The user can change this value with the `jig init --frontend-host` option.

#### port

Operator panel port number. The default is `8000`.
The user can change this value with the `jig init --frontend-port` option.

#### language

Language of operator panel. The default is `en`.
Available languages are [there](jig_panel.md#languages).

#### full_size_button

Enable full-size start/stop button layout in operator panel.
When set to `true`, the button will be displayed in full-size layout with larger dimensions and centered positioning.
Default is `false`.

#### sound_on

Enable or disable test completion sound notifications.
When set to `true`, sound will play when test execution completes (PASS/FAIL/STOP status).
Default is `false`.

#### measurement_display

Enable or disable measurement display in the operator panel.
When set to `true`, measurements created using `set_case_measurement` will be displayed as tags 
showing name, value, and unit information.
Default is `true`.

#### manual_collect

Enable or disable manual test collection mode in the [operator panel](./jig_panel.md#manual-test-selection).
When set to `true`, users can selectively choose which tests to run by checking individual test cases,
and only the selected tests will be executed when starting the test run.
When set to `false`, all discovered tests will run automatically as before.
Default is `false`.

#### test_history

Enable or disable the test history view in the operator panel.
When set to `true`, the operator can view the history of previous test runs.
Default is `false`.

#### auto_scroll

Enable optional auto-scroll and auto-expand behavior in the operator panel.
When set to `true`, suites auto-expand when one of their cases starts running,
auto-close when no case in the suite is active or failed, and the viewport
scrolls the currently running case into view. Scroll is debounced and is
suppressed for three seconds after any operator-driven scroll
(`wheel` / `touchmove` / Page / Home / End / Arrow keys), so a manual
scroll won't get yanked back by the next state update.
Default is `false`. See [auto-scroll demo](./../examples/auto_scroll_demo.md).

#### modal_result

Modal result windows settings for test completion display.

```toml
[frontend.modal_result]
enable = false
auto_dismiss_pass = true
auto_dismiss_timeout = 5
```

##### enable

Enable or disable test completion modal result windows.
When set to `true`, modal windows will display test completion status (PASS/FAIL/STOP) at the end of test execution.
Default is `false`.

##### auto_dismiss_pass

Automatically dismiss PASS result modals after the timeout period.
When set to `true`, PASS results will automatically close without requiring user interaction.
FAIL and STOP results always require manual dismissal.
Default is `true`.

##### auto_dismiss_timeout

Timeout in seconds for auto-dismissing PASS result modals.
Applies only when `auto_dismiss_pass = true`.
Default is `5` seconds.

#### reports_storage_menu

Reports storage status menu settings for the operator panel.
The menu shows the configured cloud storage status and the active local storage backend.

```toml
[frontend.reports_storage_menu]
show_standcloud = true
check_standcloud = true
```

##### show_standcloud

Show or hide the **StandCloud** section in the reports storage menu.
When set to `false`, the operator panel does not display the **StandCloud** block.
Default is `true`.

##### check_standcloud

Enable or disable **StandCloud** status checks in the reports storage menu.
When set to `false`, the menu keeps the **StandCloud** block visible but does not mark
missing **StandCloud** configuration as a storage problem.
Default is `true`.

### stand_cloud

[StandCloud](./stand_cloud.md) settings.

```toml
[stand_cloud]
address = "demo.standcloud.localhost"
connection_only = true
autosync = true
autosync_timeout = 30
api-key = "1234567890"
```

#### address

**StandCloud** service address.
To obtain one, contact **info@everypin.io**.

#### connection_only

Boolean variable, if set to `true`, **Jig** will check the connection
to the **StandCloud** service at each startup before running tests.
The default value is `false`.

If the connection fails, the tests will not run.

#### autosync

Boolean variable, if set to `true`, **Jig** will automatically send data 
to **StandCloud** upon completion of testing.

The default value is `false`.

#### autosync_timeout

This is an integer variable greater than 1, representing the time interval 
in minutes between StandCloud synchronization attempts.

The default value is `30`.

#### api-key

**StandCloud** API key.

### test_configs

Test configurations describes using the `[[test_configs]]` table array. 

#### name

A user-friendly name for the configuration.

#### file

The path to the `pytest.ini` file that defines the specific pytest arguments and test selection for this configuration.

#### description

An optional field to provide a more detailed explanation of the configuration.

### namespaces

Namespaces let the operator keep named sets of values in the panel and start
runs with one of them. See [Namespaces](./jig_panel.md#namespaces).

#### enabled

Shows the namespace switcher at the top left of the panel.

The default value is `false`.

#### fields

The values a namespace holds, as a `[[namespaces.fields]]` table array. Each
entry has:

- `name`: the key of the value, lowercase letters, digits and underscores. A
  run reads it as the start argument `namespace.<name>`. `id` and `name` are
  taken by the namespace itself.
- `label`: the text shown beside the input.
- `section`: the heading the input is shown under; optional.
- `required`: whether an empty value is refused; `true` by default.
- `placeholder`, `hint`: text shown in the empty input and under it; optional.
- `options_module`: makes the value a **choice**. It names a Python module of
  the test project that lists the choices; the panel then shows a list
  instead of an input. Optional.
- `options_depend_on`: the names of the other values the choices depend on.
  The list is asked for once they are all filled in, and again when one of
  them changes. Optional, and only with `options_module`. Two choices cannot
  depend on each other, directly or through others: neither list could be
  asked for.

```toml
[namespaces]
enabled = true

[[namespaces.fields]]
name = "instrument_api_host"
label = "Instrument API Host"
section = "Connection"
```

##### Choices listed by the project

What the choices of a value are is the project's to say, and often depends on
what was typed above: the accounts of the server at that address, the ports
of the instrument. Jig runs the module the way it runs the tests,
`python -m <options_module>` with the panel's interpreter in the tests
directory, and reads what it prints.

The module receives one JSON object on its standard input, with the name of
the value and the values typed so far:

```json
{"field": "account", "values": {"server_host": "192.0.2.10", "account": ""}}
```

and prints one on its standard output:

```json
{"options": [{"value": "0f3c", "label": "Bench 4"}]}
```

`value` is what the namespace stores and a run receives; `label` is what the
operator reads. When the module cannot list the choices it exits with a
status other than 0, and the last line it wrote to its standard error is
shown under the list. It is given 15 seconds. Both ways the text is UTF-8,
which Jig asks of the module's interpreter whatever the console's code page.

```toml
[[namespaces.fields]]
name = "server_host"
label = "Server"

[[namespaces.fields]]
name = "account"
label = "Account"
required = false
placeholder = "Default account"
options_module = "my_project.accounts"
options_depend_on = ["server_host"]
```

```python
# my_project/accounts.py
import json
import sys

request = json.load(sys.stdin)
try:
    accounts = list_accounts(request["values"]["server_host"])
except ConnectionError as error:
    sys.exit(f"The server does not answer: {error}")
print(json.dumps({"options": [{"value": a.id, "label": a.name} for a in accounts]}))
```

The value saved is not checked against the list again: the server may be off
when the namespace is edited later. It is for the test to refuse a value it
cannot use.

### run_options

Run options are choices the operator makes in the panel, handed to every run
started afterwards. See [Run options](./jig_panel.md#run-options).

Each option is an entry of the `[[run_options]]` table array:

- `name`: the key of the option, lowercase letters, digits and underscores. A
  run reads the choice as the start argument `option.<name>`.
- `label`: the text shown beside the choices.
- `choices`: at least two, as a `[[run_options.choices]]` table array. Each
  has a `value` (the start argument's value, written like a `name`), a `label`
  (the text of the button) and an optional `description` (shown when the
  pointer rests on the button).
- `default`: the `value` of the choice runs are started with until the
  operator picks another.

```toml
[[run_options]]
name = "results"
label = "Results"
default = "datastore"

[[run_options.choices]]
value = "datastore"
label = "Datastore"
description = "Recorded on the station"

[[run_options.choices]]
value = "local"
label = "Local"
description = "Kept on this computer only"
```

A project that declares none has no run option, and nothing is added to its
runs.

### extra args

Users can add their own fields to the jig.toml file and use them in test plans. 
Here is an example of how to use them:

```toml
title = "Jig TOML config"

[database]
user = "dev"
password = "dev"
host = "localhost"
port = 5984

[frontend]
host = "localhost"
port = 8000

[extra_args]
extra_arg_1 = "extra_arg_1"
extra_arg_2 = 2
```

```python
import jig

config = jig.get_jig_config()
print(config.extra_args.["extra_arg_1"])
print(config.extra_args.["extra_arg_2"])
```
