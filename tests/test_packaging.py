# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from pathlib import Path
from typing import Any

import tomli

from jig import DISTRIBUTION_NAME, __version__

PYPROJECT_PATH = Path(__file__).resolve().parent.parent / "pyproject.toml"


BUILD_SCRIPT = "scripts/hatch_build.py"


def _project_metadata() -> dict[str, Any]:
    with PYPROJECT_PATH.open("rb") as pyproject_file:
        return tomli.load(pyproject_file)["project"]


def _build_config() -> dict[str, Any]:
    with PYPROJECT_PATH.open("rb") as pyproject_file:
        return tomli.load(pyproject_file)["tool"]["hatch"]["build"]


def test_distribution_name_matches_pyproject():
    """Keep the packaged name and the name the package looks up in sync.

    `jig.__version__` resolves installed metadata by distribution name, so
    renaming the distribution in pyproject.toml must be mirrored in `jig`.
    """
    assert _project_metadata()["name"] == DISTRIBUTION_NAME


def test_version_resolves_from_installed_metadata():
    """Fail loudly when the reported version drifts from the packaged one.

    An unresolvable distribution name degrades `__version__` to "unknown"
    silently, shipping a package and a CLI that report no version.
    """
    assert __version__ == _project_metadata()["version"], (
        f"Installed {DISTRIBUTION_NAME} metadata does not match pyproject.toml. "
        f"Reinstall the package (`pip install -e .`) after a version bump."
    )


def test_frontend_build_hook_runs_for_every_target():
    """Keep the hook out of a single target's scope.

    The frontend bundle is not committed, so a wheel built straight from a
    checkout - what `pip install` from git does - only ships the panel when the
    hook runs for the wheel target too.
    """
    build_config = _build_config()

    assert build_config["hooks"]["custom"]["path"] == BUILD_SCRIPT


def test_sdist_ships_the_build_script():
    """The wheel is built from the sdist, and building it loads the hook.

    `only-packages` would otherwise leave the script behind and break the build
    from the sdist.
    """
    force_include = _build_config()["targets"]["sdist"]["force-include"]

    assert force_include[BUILD_SCRIPT] == BUILD_SCRIPT


def _build_script() -> Any:  # noqa: ANN401 — a module loaded from a path
    import importlib.util

    spec = importlib.util.spec_from_file_location("hatch_build", BUILD_SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _frontend(tmp_path: Path) -> Path:
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "App.tsx").write_text("export const a = 1;")
    (tmp_path / "package.json").write_text("{}")
    (tmp_path / "dist").mkdir()
    return tmp_path


def test_a_bundle_built_from_the_sources_there_is_kept(tmp_path: Path):
    hook = _build_script()
    frontend = _frontend(tmp_path)
    (frontend / "dist" / hook.SOURCE_STAMP).write_text(hook.source_stamp(frontend))

    assert hook.is_bundle_current(frontend)


def test_a_bundle_left_from_older_sources_is_rebuilt(tmp_path: Path):
    """Poetry reuses its clone of a git dependency, bundle included."""
    hook = _build_script()
    frontend = _frontend(tmp_path)
    (frontend / "dist" / hook.SOURCE_STAMP).write_text(hook.source_stamp(frontend))

    (frontend / "src" / "App.tsx").write_text("export const a = 2;")

    assert not hook.is_bundle_current(frontend)


def test_a_bundle_without_a_stamp_is_rebuilt(tmp_path: Path):
    assert not _build_script().is_bundle_current(_frontend(tmp_path))


def test_a_bundle_without_its_sources_is_kept(tmp_path: Path):
    (tmp_path / "dist").mkdir()

    assert _build_script().is_bundle_current(tmp_path)
