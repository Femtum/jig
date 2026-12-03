# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The times of a stored run, as an export shows them."""

from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def stand_time(epoch_seconds: int | None, timezone_name: str | None) -> datetime | None:
    """A stored time on the clock of the stand that ran the test.

    Args:
        epoch_seconds (int | None): the stored time, None if never reached.
        timezone_name (str | None): the stand's IANA time zone, as stored.

    Returns:
        datetime | None: the time in the stand's zone, in UTC when the zone
            is missing or unknown, None when there is no time.
    """
    if epoch_seconds is None:
        return None
    return datetime.fromtimestamp(epoch_seconds, tz=_zone(timezone_name))


def duration_seconds(start_time: int | None, stop_time: int | None) -> int | None:
    """How long something ran, None unless it both started and stopped."""
    if start_time is None or stop_time is None:
        return None
    return stop_time - start_time


def _zone(timezone_name: str | None) -> ZoneInfo | timezone:
    if not timezone_name:
        return timezone.utc
    try:
        return ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc
