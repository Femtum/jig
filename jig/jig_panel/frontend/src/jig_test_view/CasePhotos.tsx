// Copyright (c) 2026 Everypin
// GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import React, { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatReceivedAt, photoUrl, type CasePhoto } from "@/lib/casePhotos";

interface CasePhotosProps {
  photos: CasePhoto[];
  /** Name of the case, to title the enlarged view. */
  caseName?: string;
}

const THUMBNAIL_SIZE = 56;

/**
 * The photos taken as the evidence of a case, as thumbnails under it.
 *
 * Clicking one opens it large, with the time it was taken and its SHA-256,
 * the hash the report keeps to prove a file on disk is the photo taken
 * during the run.
 *
 * @param {CasePhotosProps} props - The photos of the case.
 * @returns {JSX.Element | null} The thumbnails, or nothing without photos.
 */
export function CasePhotos(props: Readonly<CasePhotosProps>): JSX.Element | null {
  const { t, i18n } = useTranslation();
  const [opened, setOpened] = useState<CasePhoto | null>(null);

  if (props.photos.length === 0) {
    return null;
  }

  return (
    <>
      <div className="flex flex-wrap gap-2" style={{ marginBottom: "10px" }}>
        {props.photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setOpened(photo)}
            className="overflow-hidden rounded-md border hover:opacity-80"
            style={{ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, padding: 0 }}
            aria-label={t("casePhotos.open", { index: index + 1 })}
          >
            <img
              src={photoUrl(photo.id)}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </button>
        ))}
      </div>
      <Dialog
        open={opened !== null}
        onOpenChange={(isOpen) => !isOpen && setOpened(null)}
      >
        {opened && (
          <DialogContent className="sm:max-w-3xl">
            <DialogTitle>{props.caseName ?? t("casePhotos.title")}</DialogTitle>
            <img
              src={photoUrl(opened.id)}
              alt={props.caseName ?? t("casePhotos.title")}
              className="max-h-[70vh] w-full rounded-md object-contain"
            />
            <DialogDescription asChild>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt>{t("casePhotos.takenAt")}</dt>
                <dd>{formatReceivedAt(opened.received_at, i18n.language)}</dd>
                <dt>{t("casePhotos.sha256")}</dt>
                <dd className="font-mono break-all">{opened.sha256}</dd>
              </dl>
            </DialogDescription>
            <a
              href={photoUrl(opened.id)}
              target="_blank"
              rel="noreferrer"
              className="text-sm underline"
            >
              {t("casePhotos.openOriginal")}
            </a>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
