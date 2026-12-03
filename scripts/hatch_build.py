"""Custom build script for hatch backend."""  # noqa: INP001

import hashlib
import subprocess
from pathlib import Path

from hatchling.builders.hooks.plugin.interface import BuildHookInterface  # type: ignore

FRONTEND_PATH = Path("jig") / "jig_panel" / "frontend"
BUNDLE_PATH = FRONTEND_PATH / "dist"

#: Written into the bundle: a hash of the sources it was built from.
SOURCE_STAMP = ".source-stamp"

#: What the bundle is built from, relative to the frontend folder.
SOURCE_PATTERNS = (
    "src/**/*",
    "public/**/*",
    "index.html",
    "package.json",
    "yarn.lock",
    "vite.config.mts",
    "tsconfig.json",
)

MISSING_COREPACK_MESSAGE = (
    "Building the operator panel frontend requires corepack, which ships with "
    "Node.js 20 and later."
)


class CustomHook(BuildHookInterface):
    """Bundles the operator panel frontend into the distribution.

    The bundle is not committed, so a build from a fresh checkout - a `pip
    install` from git, for instance - has to produce it. Without it the panel
    has no static files to serve and fails to start.
    """

    def initialize(self, version: str, build_data: dict) -> None:  # noqa: ARG002
        """Build the frontend bundle unless the one there matches the sources.

        A bundle left in the build tree by an earlier build is not enough:
        Poetry and pip reuse their clone of a git dependency, so a bundle built
        at an older commit would ship with the newer Python, and the panel
        would lack whatever its sources gained since.
        """
        frontend_path = Path(self.root) / FRONTEND_PATH
        if is_bundle_current(frontend_path):
            return

        _run_yarn(frontend_path, "install")
        _run_yarn(frontend_path, "build")
        (frontend_path / "dist" / SOURCE_STAMP).write_text(source_stamp(frontend_path))


def source_stamp(frontend_path: Path) -> str:
    """A hash of every source file the bundle is built from, names included."""
    digest = hashlib.sha256()
    files = sorted(
        {
            path
            for pattern in SOURCE_PATTERNS
            for path in frontend_path.glob(pattern)
            if path.is_file()
        },
    )
    for path in files:
        digest.update(path.relative_to(frontend_path).as_posix().encode())
        digest.update(b"\0")
        digest.update(path.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


def is_bundle_current(frontend_path: Path) -> bool:
    """Whether the bundle there was built from the sources there.

    Without sources, as in a build that only has the bundle, the bundle is
    the best there is and is kept.
    """
    bundle = frontend_path / "dist"
    if not bundle.is_dir():
        return False
    if not (frontend_path / "package.json").is_file():
        return True
    stamp = bundle / SOURCE_STAMP
    return stamp.is_file() and stamp.read_text() == source_stamp(frontend_path)


def _run_yarn(frontend_path: Path, *arguments: str) -> None:
    # Through corepack rather than a bare `yarn`, so the build always uses the
    # version pinned in package.json instead of whichever yarn is installed.
    command = ["corepack", "yarn", *arguments]
    try:
        completed = subprocess.run(command, cwd=frontend_path, check=False)  # noqa: S603
    except FileNotFoundError as error:
        raise OSError(MISSING_COREPACK_MESSAGE) from error

    if completed.returncode:
        msg = f"`{' '.join(command)}` failed while building the operator panel"
        raise OSError(msg)
