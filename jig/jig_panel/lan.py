# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The address another device on the local network reaches the panel at."""

from __future__ import annotations

import os
import socket

#: Set it when the panel serves several networks and the wrong one is picked,
#: e.g. to the laptop's hotspot address.
CAPTURE_HOST_ENV = "JIG_CAPTURE_HOST"

_LOOPBACK_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})
_ALL_INTERFACES = frozenset({"0.0.0.0", "::", ""})  # noqa: S104

# Never contacted: connecting a UDP socket only asks the OS which interface
# would route there, which is the address other devices reach us on.
_ROUTE_PROBE = ("192.0.2.1", 9)


def reachable_host(frontend_host: str) -> str | None:
    """The host a phone on the network opens, or None if the panel is local only.

    Args:
        frontend_host (str): the host the panel listens on.

    Returns:
        str | None: an address other devices can reach, None on loopback.
    """
    if frontend_host in _LOOPBACK_HOSTS:
        return None
    if frontend_host not in _ALL_INTERFACES:
        return frontend_host
    return os.environ.get(CAPTURE_HOST_ENV) or _routed_address()


def _routed_address() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(_ROUTE_PROBE)
            address = probe.getsockname()[0]
    except OSError:
        return None
    return None if address.startswith("127.") else address
