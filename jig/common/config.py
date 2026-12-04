# Copyright (c) 2024 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
from __future__ import annotations

import re
from enum import Enum
from logging import getLogger
from os import getenv
from pathlib import Path

import tomli
import tomli_w
from dotenv import load_dotenv
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
    field_validator,
    model_validator,
)

from jig.common.singleton import SingletonMeta

logger = getLogger(__name__)


class StorageType(str, Enum):
    """Storage backend types for Jig data persistence.

    Attributes:
        JSON: JSON file-based storage on local filesystem
        COUCHDB: CouchDB database storage
    """

    JSON = "json"
    COUCHDB = "couchdb"


class DatabaseConfig(BaseModel):
    """Database configuration."""

    model_config = ConfigDict(extra="forbid")

    storage_type: StorageType = StorageType.COUCHDB
    user: str = "dev"
    password: str = "dev"
    host: str = "localhost"
    port: int = 5984
    doc_id: str = Field(exclude=True, default="")
    url: str = Field(exclude=True, default="")
    # This field is relevant only when storage_type is "json"
    storage_path: str = Field(exclude=True, default=".jig")

    def model_post_init(self, __context) -> None:  # noqa: ANN001,PYI063
        """Get database connection url."""
        self.url = self.get_url()

    def get_url(self) -> str:
        """Get database connection url.

        Returns:
            str: database connection url
        """
        credentials = f"{self.user}:{self.password}"
        uri = f"{self.host}:{self.port!s}"
        return f"http://{credentials}@{uri}/"


class ReportsStorageMenuConfig(BaseModel):
    """Reports storage menu configuration."""

    model_config = ConfigDict(extra="forbid")

    show_standcloud: bool = True
    check_standcloud: bool = True


class FrontendConfig(BaseModel):
    """Frontend configuration."""

    model_config = ConfigDict(extra="forbid")

    host: str = "localhost"
    port: int = 8000
    language: str = "en"
    full_size_button: bool = False
    sound_on: bool = False
    manual_collect: bool = False
    measurement_display: bool = True
    test_history: bool = False
    auto_scroll: bool = False
    modal_result: ModalResultConfig = Field(default_factory=lambda: ModalResultConfig())
    reports_storage_menu: ReportsStorageMenuConfig = Field(
        default_factory=lambda: ReportsStorageMenuConfig(),
    )


class ModalResultConfig(BaseModel):
    """Modal result configuration."""

    model_config = ConfigDict(extra="forbid")

    enable: bool = False
    auto_dismiss_pass: bool = True
    auto_dismiss_timeout: int = 5


class StandCloudConfig(BaseModel):
    """StandCloud configuration."""

    model_config = ConfigDict(extra="forbid")

    address: str = "standcloud.everypin.io"
    connection_only: bool = False
    autosync: bool = False
    autosync_timeout: int = 30  # 30 minutes
    api_key: str = ""


class TestConfig(BaseModel):
    """Test configuration entry."""

    model_config = ConfigDict(extra="allow")

    name: str
    description: str = ""
    file: str | None = None


class TestConfigs(BaseModel):
    """Test configurations container."""

    model_config = ConfigDict(extra="allow")

    available: list[str] = []


#: Keys a namespace always has, which no field may take.
RESERVED_NAMESPACE_FIELD_NAMES = frozenset({"id", "name"})
# What a run receives as `namespace.<key>` or `option.<key>=<value>`.
_START_ARG_KEY = re.compile(r"^[a-z][a-z0-9_]*$")
# What `python -m` takes: nothing that could be read as another argument.
_MODULE_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$")


class NamespaceFieldConfig(BaseModel):
    """A value every namespace holds, as the form of a namespace asks for it."""

    model_config = ConfigDict(extra="forbid")

    name: str
    label: str
    section: str = ""
    required: bool = True
    placeholder: str = ""
    hint: str = ""
    options_module: str = ""
    options_depend_on: list[str] = []

    @field_validator("name")
    @classmethod
    def _name_is_a_key(cls, name: str) -> str:
        if not _START_ARG_KEY.fullmatch(name):
            msg = (
                f"A namespace field name must be lowercase letters, digits and "
                f"underscores, starting with a letter; got {name!r}"
            )
            raise ValueError(msg)
        if name in RESERVED_NAMESPACE_FIELD_NAMES:
            msg = f"A namespace field cannot be named {name!r}: every namespace has one"
            raise ValueError(msg)
        return name

    @field_validator("options_module")
    @classmethod
    def _options_module_is_a_module(cls, options_module: str) -> str:
        if options_module and not _MODULE_NAME.fullmatch(options_module):
            msg = (
                f"options_module must be a Python module as `python -m` takes "
                f"it, such as my_project.choices; got {options_module!r}"
            )
            raise ValueError(msg)
        return options_module

    @model_validator(mode="after")
    def _only_a_choice_depends_on_values(self) -> NamespaceFieldConfig:
        if self.options_depend_on and not self.options_module:
            msg = (
                f"Namespace field {self.name!r} has options_depend_on but no "
                f"options_module to list its choices"
            )
            raise ValueError(msg)
        return self


class NamespacesConfig(BaseModel):
    """Namespaces: named sets of values, picked in the panel, handed to each run."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool = False
    fields: list[NamespaceFieldConfig] = []

    @field_validator("fields")
    @classmethod
    def _field_names_are_unique(
        cls,
        fields: list[NamespaceFieldConfig],
    ) -> list[NamespaceFieldConfig]:
        names = [namespace_field.name for namespace_field in fields]
        if len(names) != len(set(names)):
            msg = "Two namespace fields share a name"
            raise ValueError(msg)
        for namespace_field in fields:
            for dependency in namespace_field.options_depend_on:
                if dependency == namespace_field.name or dependency not in names:
                    msg = (
                        f"The choices of namespace field {namespace_field.name!r} "
                        f"depend on {dependency!r}, which is not another field"
                    )
                    raise ValueError(msg)
        _refuse_dependency_cycles(fields)
        return fields


def _refuse_dependency_cycles(fields: list[NamespaceFieldConfig]) -> None:
    """Refuse choices that wait for each other: neither list could ever be asked for."""
    dependencies = {
        namespace_field.name: namespace_field.options_depend_on
        for namespace_field in fields
    }

    def reaches(start: str, name: str, seen: frozenset[str]) -> bool:
        return any(
            dependency == start
            or (
                dependency not in seen
                and reaches(start, dependency, seen | {dependency})
            )
            for dependency in dependencies[name]
        )

    for name in dependencies:
        if reaches(name, name, frozenset({name})):
            msg = (
                f"The choices of namespace field {name!r} depend, through other "
                f"fields, on {name!r} itself"
            )
            raise ValueError(msg)


class RunOptionChoiceConfig(BaseModel):
    """One of the values a run option can take."""

    model_config = ConfigDict(extra="forbid")

    value: str
    label: str
    description: str = ""

    @field_validator("value")
    @classmethod
    def _value_is_a_key(cls, value: str) -> str:
        if not _START_ARG_KEY.fullmatch(value):
            msg = (
                f"The value of a run option choice must be lowercase letters, "
                f"digits and underscores, starting with a letter; got {value!r}"
            )
            raise ValueError(msg)
        return value


MINIMUM_RUN_OPTION_CHOICES = 2


class RunOptionConfig(BaseModel):
    """A choice the operator makes in the panel, handed to each run."""

    model_config = ConfigDict(extra="forbid")

    name: str
    label: str
    choices: list[RunOptionChoiceConfig]
    default: str

    @field_validator("name")
    @classmethod
    def _name_is_a_key(cls, name: str) -> str:
        if not _START_ARG_KEY.fullmatch(name):
            msg = (
                f"A run option name must be lowercase letters, digits and "
                f"underscores, starting with a letter; got {name!r}"
            )
            raise ValueError(msg)
        return name

    @field_validator("choices")
    @classmethod
    def _choices_are_distinct(
        cls,
        choices: list[RunOptionChoiceConfig],
    ) -> list[RunOptionChoiceConfig]:
        if len(choices) < MINIMUM_RUN_OPTION_CHOICES:
            msg = "A run option needs at least two choices"
            raise ValueError(msg)
        values = [choice.value for choice in choices]
        if len(values) != len(set(values)):
            msg = "Two choices of a run option share a value"
            raise ValueError(msg)
        return choices

    @model_validator(mode="after")
    def _default_is_a_choice(self) -> RunOptionConfig:
        if self.default not in {choice.value for choice in self.choices}:
            msg = (
                f"The default of run option {self.name!r}, {self.default!r}, "
                f"is not one of its choices"
            )
            raise ValueError(msg)
        return self


class JigConfig(BaseModel, extra="allow"):
    """Jig configuration."""

    model_config = ConfigDict(extra="allow")

    title: str = "Jig TOML config"
    tests_name: str = ""
    database: DatabaseConfig = DatabaseConfig()
    frontend: FrontendConfig = FrontendConfig()
    stand_cloud: StandCloudConfig = StandCloudConfig()
    current_test_config: str = ""
    test_configs: list[TestConfig] = []
    namespaces: NamespacesConfig = NamespacesConfig()
    run_options: list[RunOptionConfig] = []

    @field_validator("run_options")
    @classmethod
    def _run_option_names_are_unique(
        cls,
        run_options: list[RunOptionConfig],
    ) -> list[RunOptionConfig]:
        names = [option.name for option in run_options]
        if len(names) != len(set(names)):
            msg = "Two run options share a name"
            raise ValueError(msg)
        return run_options

    def model_post_init(self, __context) -> None:  # noqa: ANN001,PYI063
        """Get database document name."""
        self.database.doc_id = self.get_doc_id()

    def get_doc_id(self) -> str:
        """Update database document name."""
        return f"{self.frontend.host}_{self.frontend.port}"


class ConfigManager(metaclass=SingletonMeta):
    """Jig configuration manager."""

    def __init__(self) -> None:
        self._config = JigConfig()
        self._tests_path = Path.cwd()

    @property
    def config(self) -> JigConfig:
        """Get Jig configuration.

        Returns:
            JigConfig: Jig configuration
        """
        return self._config

    @property
    def tests_path(self) -> Path:
        """Get tests path.

        Returns:
            Path: Jig tests path
        """
        return self._tests_path

    def init_config(  # noqa: PLR0913
        self,
        tests_name: str,
        database_user: str,
        database_password: str,
        database_host: str,
        database_port: int,
        frontend_host: str,
        frontend_port: int,
        frontend_language: str,
        sc_address: str,
        sc_connection_only: bool,
        sc_autosync: bool,
        sc_api_key: str,
        storage_type: str,
    ) -> None:
        """Initialize the Jig configuration.

        Only call once to create a configuration.

        Args:
            tests_name (str): Tests suite name.
            database_user (str): Database user name.
            database_password (str): Database password.
            database_host (str): Database host.
            database_port (int): Database port.
            frontend_host (str): Operator panel host.
            frontend_port (int): Operator panel port.
            frontend_language (str): Operator panel language.
            sc_address (str): StandCloud address.
            sc_connection_only (bool): StandCloud check availability.
            sc_autosync (bool): StandCloud auto syncronization.
            sc_api_key (str): StandCloud API key.
            storage_type (str): Database storage type.
        """
        self._config.tests_name = tests_name
        self._config.frontend.host = frontend_host
        self._config.frontend.port = frontend_port
        self._config.frontend.language = frontend_language
        self._config.database.user = database_user
        self._config.database.storage_type = StorageType(storage_type)
        self._config.database.password = database_password
        self._config.database.host = database_host
        self._config.database.port = database_port
        self._config.database.doc_id = self._config.get_doc_id()
        self._config.database.url = self._config.database.get_url()
        self._config.stand_cloud.address = sc_address
        self._config.stand_cloud.connection_only = sc_connection_only
        self._config.stand_cloud.autosync = sc_autosync
        self._config.stand_cloud.api_key = sc_api_key

    def create_config(self, parent_dir: Path) -> None:
        """Create Jig configuration.

        Args:
            parent_dir (Path): Configuration file parent directory.
        """
        # test_config is filled in by the user as an array
        config_str = tomli_w.dumps(self._config.model_dump(exclude="test_configs"))
        with Path.open(parent_dir / "jig.toml", "w") as file:
            file.write(config_str)

    def read_config(self, toml_path: Path) -> JigConfig | None:
        """Read Jig configuration.

        Args:
            toml_path (Path): jig.toml file path.

        Returns:
            JigConfig | None: Jig configuration
        """
        self._tests_path = toml_path
        toml_file = toml_path / "jig.toml"
        if not toml_file.exists():
            # TODO (xorialexandrov): Add a log that cannot cause tests to fail
            return None
        try:
            with Path.open(toml_path / "jig.toml", "rb") as f:
                toml_data = tomli.load(f)
        except tomli.TOMLDecodeError as exc:
            msg = f"Error parsing TOML: {exc}"
            logger.exception(msg)
            return None

        try:
            self._config = JigConfig(**toml_data)
        except ValidationError:
            logger.exception("Error parsing TOML")
            return None
        if not load_dotenv(Path(self._tests_path / ".env")):
            load_dotenv()

        sc_api_key = getenv("JIG_SC_API_KEY")
        self._config.stand_cloud.api_key = (
            sc_api_key if sc_api_key is not None else self._config.stand_cloud.api_key
        )

        # The panel host may be chosen per launch, e.g. 0.0.0.0 to reach the
        # panel from a tablet, without editing a jig.toml that is committed.
        # The pytest process inherits the variable, so both processes agree
        # on the live document, whose id is built from the host.
        frontend_host = getenv("JIG_FRONTEND_HOST")
        if frontend_host:
            self._config.frontend.host = frontend_host
            self._config.database.doc_id = self._config.get_doc_id()
        return self._config

    def set_current_test_config(self, config_name: str) -> None:
        """Set current test configuration.

        Args:
            config_name (str): Test configuration name
        """
        if self._config.test_configs == []:
            logger.warning("No test configurations available.")
            return

        available_configs = [config.name for config in self._config.test_configs]
        if config_name in available_configs:
            self._config.current_test_config = config_name
        else:
            msg = (
                f"Test configuration {config_name} not ",
                "found among available configurations.",
            )
            logger.warning(msg)
