# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""Taking a dialog's photos with a phone while the operator works at a laptop.

The photo dialog on the laptop shows a QR code. The phone, on the same
network, opens `/capture/<token>`: a page with nothing but the camera, which
uploads to that dialog alone. The laptop's dialog lists the photos as they
arrive, and the operator confirms there. A token is only valid while its
dialog is open, so a scanned code cannot reach another step.
"""

from __future__ import annotations

import html
import logging
from typing import Final

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, Response

from jig.common.config import ConfigManager
from jig.jig_panel.lan import reachable_host
from jig.pytest_jig.utils.photo_store import (
    PhotoError,
    add_capture_photo,
    capture_photos,
    is_capture_open,
    save_photo,
)

logger = logging.getLogger(__name__)
router = APIRouter()


def capture_url(token: str) -> str | None:
    """Where a phone opens the capture page, None if the panel is local only."""
    frontend = ConfigManager().config.frontend
    host = reachable_host(frontend.host)
    if host is None:
        return None
    return f"http://{host}:{frontend.port}/capture/{token}"


@router.get("/api/capture/{token}")
def get_capture(token: str) -> dict:
    """The capture page's address, for the dialog to show; None on localhost."""
    _require_open(token)
    return {"url": capture_url(token)}


@router.get("/api/capture/{token}/qr.svg")
def get_capture_qr(token: str) -> Response:
    """The capture page's address as a QR code.

    Raises:
        HTTPException: 404 if the panel is local only.
    """
    _require_open(token)
    url = capture_url(token)
    if url is None:
        raise HTTPException(status_code=404, detail="The panel is local only")
    image = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage)
    return Response(content=image.to_string(), media_type="image/svg+xml")


@router.get("/api/capture/{token}/photos")
def get_capture_photos(token: str) -> dict:
    """The photos a device sent to the dialog so far, oldest first."""
    _require_open(token)
    return {"photos": [photo.to_dict() for photo in capture_photos(token)]}


@router.post("/api/capture/{token}/photos")
async def post_capture_photo(token: str, request: Request) -> dict:
    """Store a photo a device took for the dialog, and list it there.

    Raises:
        HTTPException: 404 once the dialog is answered, 400 if not a photo.
    """
    _require_open(token)
    logger.info("Capture %s: receiving a photo", token[:6])
    try:
        content_type = request.headers.get("content-type", "")
        photo = save_photo(await request.body(), content_type)
        add_capture_photo(token, photo)
    except PhotoError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"id": photo.id, "sha256": photo.sha256}


@router.get("/capture/{token}", response_class=HTMLResponse)
def capture_page(token: str) -> HTMLResponse:
    """The phone's page: take or choose photos, sent to the dialog at once."""
    language = ConfigManager().config.frontend.language
    if language not in _STRINGS:
        language = "en"
    if not _is_open(token):
        return HTMLResponse(_page(language, closed=True), status_code=404)
    return HTMLResponse(_page(language, closed=False))


def _is_open(token: str) -> bool:
    try:
        return is_capture_open(token)
    except PhotoError:
        return False


def _require_open(token: str) -> None:
    if not _is_open(token):
        raise HTTPException(status_code=404, detail="This photo request is closed")


_STRINGS: Final = {
    "en": {
        "title": "Take photos",
        "intro": "Photos go straight to the step open on the computer.",
        "take": "Take photo",
        "choose": "Choose photos",
        "sending": "Sending…",
        "sent": "Sent. Take another, or confirm on the computer.",
        "failed": "Not sent. Try again.",
        "closed": "This step is already answered. Scan the code of the open step.",
    },
    "fr": {
        "title": "Prendre des photos",
        "intro": "Les photos vont directement à l'étape ouverte sur l'ordinateur.",
        "take": "Prendre une photo",
        "choose": "Choisir des photos",
        "sending": "Envoi…",
        "sent": "Envoyée. Prenez-en une autre, ou confirmez sur l'ordinateur.",
        "failed": "Non envoyée. Réessayez.",
        "closed": "Cette étape est déjà répondue. Scannez le code de l'étape ouverte.",
    },
}


def _page(language: str, *, closed: bool) -> str:
    text = {key: html.escape(value) for key, value in _STRINGS[language].items()}
    if closed:
        body = f"<p>{text['closed']}</p>"
    else:
        body = f"""
<p>{text['intro']}</p>
<label class="button primary">{text['take']}
  <input type="file" accept="image/*" capture="environment" hidden></label>
<label class="button">{text['choose']}
  <input type="file" accept="image/*" multiple hidden></label>
<p id="status" role="status"></p>
<div id="sent"></div>
<script>
const status = document.getElementById("status");
const sent = document.getElementById("sent");
const say = {{sending: "{text['sending']}", sent: "{text['sent']}",
              failed: "{text['failed']}"}};
const uploadUrl =
  location.pathname.replace("/capture/", "/api/capture/") + "/photos";
const megabytes = (bytes) => (bytes / 1048576).toFixed(1) + " MB";
// XMLHttpRequest rather than fetch: it reports upload progress, and a
// network error or a timeout ends the wait with a message instead of
// leaving "Sending…" on screen forever.
function send(file) {{
  return new Promise((resolve) => {{
    const request = new XMLHttpRequest();
    request.open("POST", uploadUrl);
    request.setRequestHeader("Content-Type", file.type || "image/jpeg");
    request.timeout = 180000;
    request.upload.onprogress = (event) => {{
      const done = event.lengthComputable
        ? Math.round((100 * event.loaded) / event.total) + " %"
        : "";
      status.textContent =
        say.sending + " " + done + " (" + megabytes(file.size) + ")";
    }};
    const fail = (why) => {{
      status.textContent = say.failed + " (" + why + ")";
      resolve();
    }};
    request.onerror = () => fail("network error");
    request.ontimeout = () => fail("timed out");
    request.onload = () => {{
      if (request.status !== 200) {{
        let detail = request.status;
        try {{
          detail = JSON.parse(request.responseText).detail || detail;
        }} catch (e) {{}}
        fail(detail);
        return;
      }}
      const image = document.createElement("img");
      image.src = "/api/photos/" + JSON.parse(request.responseText).id;
      sent.prepend(image);
      status.textContent = say.sent;
      resolve();
    }};
    status.textContent = say.sending + " (" + megabytes(file.size) + ")";
    request.send(file);
  }});
}}
for (const input of document.querySelectorAll("input")) {{
  input.addEventListener("change", async () => {{
    for (const file of input.files) {{ await send(file); }}
    input.value = "";
  }});
}}
</script>"""
    return f"""<!doctype html>
<html lang="{language}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{text['title']}</title>
<style>
body{{font-family:system-ui,sans-serif;margin:24px;line-height:1.5}}
.button{{display:block;text-align:center;padding:16px;margin:12px 0;
  border:1px solid #888;border-radius:10px;font-size:18px}}
.primary{{background:#1f6feb;color:#fff;border-color:#1f6feb}}
#sent{{display:flex;flex-wrap:wrap;gap:8px}}
#sent img{{width:88px;height:88px;object-fit:cover;border-radius:8px}}
</style></head>
<body><h1>{text['title']}</h1>{body}</body></html>"""
