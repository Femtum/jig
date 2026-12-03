// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React, { useEffect, useRef, useState } from "react";
import { Button, Intent, Tag } from "@blueprintjs/core";
import { useTranslation } from "react-i18next";

import { photoUrl } from "@/lib/casePhotos";
import {
  newCapturedPhotos,
  uploadPhoto,
  type StoredPhoto,
  type PhotoBounds,
  type PhotoProblem,
  type TakenPhoto,
} from "@/lib/photoWidget";

interface PhotoWidgetProps {
  photos: TakenPhoto[];
  setPhotos: React.Dispatch<React.SetStateAction<TakenPhoto[]>>;
  bounds: PhotoBounds;
  /** The problem last found when the operator tried to answer. */
  problem: PhotoProblem;
  /** Token a phone uploads under after scanning the QR code. */
  captureToken?: string;
}

const THUMBNAIL_SIZE = 96;
const QR_SIZE = 132;
const CAPTURE_POLL_INTERVAL_MS = 1500;

let photoCounter = 0;

/**
 * A key for a photo in the dialog.
 *
 * Not `crypto.randomUUID()`: a phone reaches the panel over plain http on the
 * local network, and browsers only offer it to secure pages. The file input
 * itself needs no secure page, which is why the camera goes through it rather
 * than through `getUserMedia`.
 *
 * @returns {string} A key unique within this page.
 */
const nextPhotoKey = (): string => {
  photoCounter += 1;
  return `photo-${Date.now()}-${photoCounter}`;
};

/**
 * Photos as evidence of a step.
 *
 * "Take photo" opens the rear camera on a phone (`capture="environment"`);
 * "Choose file" opens the gallery or a file chooser. Each photo shows at once
 * from the device and uploads behind its thumbnail, so the dialog answer only
 * has to name the photos the server already holds.
 *
 * @param {PhotoWidgetProps} props - The photos and how many are wanted.
 * @returns {JSX.Element} The widget.
 */
export function PhotoWidgetComponent(
  props: Readonly<PhotoWidgetProps>,
): JSX.Element {
  const { t } = useTranslation();
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { photos, setPhotos, bounds, captureToken } = props;
  const remaining = bounds.max - photos.length;
  const [captureUrl, setCaptureUrl] = useState<string | null>(null);
  // The phone's photos stay listed under the capture token after the operator
  // removes them here, so the poll must be told not to bring them back.
  const removedIds = useRef(new Set<string>());

  // A phone that scanned the QR code uploads under the capture token; the
  // photos it sends join the dialog as they arrive. On a panel served to
  // localhost only, there is no address to give a phone, and no code.
  useEffect(() => {
    if (!captureToken) {
      return undefined;
    }
    const base = `/api/capture/${encodeURIComponent(captureToken)}`;
    let stopped = false;
    fetch(base)
      .then((response) => (response.ok ? response.json() : { url: null }))
      .then((body: { url: string | null }) => {
        if (!stopped) {
          setCaptureUrl(body.url);
        }
      })
      .catch(() => setCaptureUrl(null));
    const poll = setInterval(() => {
      fetch(`${base}/photos`)
        .then((response) => (response.ok ? response.json() : { photos: [] }))
        .then((body: { photos: StoredPhoto[] }) => {
          if (stopped) {
            return;
          }
          setPhotos((current) => {
            const added = newCapturedPhotos(
              current,
              removedIds.current,
              body.photos,
              photoUrl,
            );
            const room = Math.max(bounds.max - current.length, 0);
            return added.length ? [...current, ...added.slice(0, room)] : current;
          });
        })
        .catch(() => undefined);
    }, CAPTURE_POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(poll);
    };
  }, [captureToken, bounds.max, setPhotos]);
  // The local files, kept so a failed upload can be retried without retaking it.
  const retryFiles = useRef(new Map<string, File>());


  const updatePhoto = (key: string, change: Partial<TakenPhoto>) =>
    setPhotos((current) =>
      current.map((photo) =>
        photo.key === key ? { ...photo, ...change } : photo,
      ),
    );

  const startUpload = (key: string, file: File) => {
    updatePhoto(key, { state: "uploading" });
    uploadPhoto(file)
      .then((id) => updatePhoto(key, { state: "uploaded", id }))
      .catch((error) => {
        console.error("Photo upload failed:", error);
        updatePhoto(key, { state: "failed" });
      });
  };

  const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(
      0,
      Math.max(remaining, 0),
    );
    // Clear the input so the same file can be chosen again after a removal.
    event.target.value = "";
    files.forEach((file) => {
      const key = nextPhotoKey();
      setPhotos((current) => [
        ...current,
        { key, previewUrl: URL.createObjectURL(file), state: "uploading" },
      ]);
      retryFiles.current.set(key, file);
      startUpload(key, file);
    });
  };

  const removePhoto = (key: string) => {
    const removedId = photos.find((photo) => photo.key === key)?.id;
    if (removedId) {
      removedIds.current.add(removedId);
    }
    setPhotos((current) => {
      const removed = current.find((photo) => photo.key === key);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return current.filter((photo) => photo.key !== key);
    });
    retryFiles.current.delete(key);
  };

  const retryPhoto = (key: string) => {
    const file = retryFiles.current.get(key);
    if (file) {
      startUpload(key, file);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <Button
          large
          icon="camera"
          intent={Intent.PRIMARY}
          disabled={remaining <= 0}
          onClick={() => cameraInput.current?.click()}
        >
          {t("operatorDialog.photo.takePhoto")}
        </Button>
        <Button
          large
          icon="folder-open"
          disabled={remaining <= 0}
          onClick={() => fileInput.current?.click()}
        >
          {t("operatorDialog.photo.chooseFile")}
        </Button>
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={handleFiles}
        />
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={handleFiles}
        />
      </div>
      {captureUrl && captureToken && (
        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <img
            src={`/api/capture/${encodeURIComponent(captureToken)}/qr.svg`}
            alt={captureUrl}
            width={QR_SIZE}
            height={QR_SIZE}
            style={{ background: "#fff", padding: 6, borderRadius: 4 }}
          />
          <div style={{ fontSize: "0.9em" }}>
            <div>{t("operatorDialog.photo.scanHint")}</div>
            <div style={{ opacity: 0.7, wordBreak: "break-all" }}>{captureUrl}</div>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {photos.map((photo) => (
          <div
            key={photo.key}
            style={{
              position: "relative",
              width: THUMBNAIL_SIZE,
              height: THUMBNAIL_SIZE,
            }}
          >
            <img
              src={photo.previewUrl}
              alt=""
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                borderRadius: 4,
                opacity: photo.state === "uploaded" ? 1 : 0.5,
                outline:
                  photo.state === "failed" ? "2px solid #cd4246" : "none",
              }}
            />
            <Button
              small
              icon="cross"
              aria-label={t("operatorDialog.photo.remove")}
              onClick={() => removePhoto(photo.key)}
              style={{ position: "absolute", top: 2, right: 2 }}
            />
            {photo.state === "uploading" && (
              <Tag minimal style={{ position: "absolute", bottom: 2, left: 2 }}>
                {t("operatorDialog.photo.uploading")}
              </Tag>
            )}
            {photo.state === "failed" && (
              <Button
                small
                icon="refresh"
                intent={Intent.DANGER}
                title={t("operatorDialog.photo.uploadFailed")}
                onClick={() => retryPhoto(photo.key)}
                style={{ position: "absolute", bottom: 2, left: 2 }}
              />
            )}
          </div>
        ))}
      </div>
      <div style={{ fontSize: "0.9em", opacity: 0.8 }}>
        {t("operatorDialog.photo.count", {
          count: photos.filter((photo) => photo.state === "uploaded").length,
          max: bounds.max,
        })}
      </div>
      {props.problem && (
        <div style={{ color: "#cd4246" }}>
          {t(`operatorDialog.photo.${props.problem}`, { min: bounds.min })}
        </div>
      )}
    </div>
  );
}
