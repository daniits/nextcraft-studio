"use client";

import { useEffect, useRef } from "react";
import type { LivePhoto } from "@/lib/gallery-client";
import { IconArrow, IconClose, IconDownload, IconHeart } from "./Icons";

/**
 * Full-screen photo viewer for the client gallery. A native <dialog> opened with showModal(), so it sits
 * above the gallery dialog. Swipe / arrow keys to move, Esc or ✕ to close.
 */
export default function PhotoViewer({
  photos,
  index,
  watermark,
  onIndex,
  onClose,
  onToggleFav,
}: {
  photos: LivePhoto[];
  index: number;
  /** Studio name shown over the photo when auto-watermark is on (null = off) */
  watermark: string | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  onToggleFav: (p: LivePhoto) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const photo = photos[index];
  const count = photos.length;

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  // Preload the neighbours so swiping feels instant
  useEffect(() => {
    for (const i of [index - 1, index + 1]) {
      const url = photos[i]?.viewUrl;
      if (url) new Image().src = url;
    }
  }, [index, photos]);

  const go = (step: number) => {
    if (!count) return;
    onIndex((index + step + count) % count);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onIndex((index + 1) % Math.max(count, 1));
      else if (e.key === "ArrowLeft") onIndex((index - 1 + Math.max(count, 1)) % Math.max(count, 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, count, onIndex]);

  if (!photo) return null;

  return (
    <dialog
      ref={ref}
      className="viewer"
      aria-label={`Photo ${index + 1} of ${count}`}
      onCancel={(e) => {
        // Esc closes only the viewer, not the gallery underneath
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header className="viewer__bar">
        <span className="viewer__count">
          {index + 1} / {count}
        </span>
        <span className="viewer__name">{photo.fileName}</span>
        <div className="viewer__tools">
          <button
            type="button"
            className={`viewer__btn ${photo.isFavorited ? "is-fav" : ""}`}
            aria-pressed={photo.isFavorited}
            aria-label={photo.isFavorited ? "Remove from favourites" : "Add to favourites"}
            onClick={() => onToggleFav(photo)}
          >
            <IconHeart />
          </button>
          {photo.downloadUrl && (
            <a className="viewer__btn" href={photo.downloadUrl} aria-label={`Download ${photo.fileName}`} title="Download full resolution">
              <IconDownload />
            </a>
          )}
          <button type="button" className="viewer__btn" aria-label="Close" onClick={onClose}>
            <IconClose />
          </button>
        </div>
      </header>

      <div
        className="viewer__stage"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        {photo.viewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed R2 URL
          <img key={photo.id} className="viewer__img" src={photo.viewUrl} alt={photo.fileName} draggable={false} />
        ) : (
          <p className="viewer__missing">This photo is still processing.</p>
        )}
        {watermark && <span className="viewer__wm">{watermark}</span>}
      </div>

      {count > 1 && (
        <>
          <button type="button" className="viewer__nav viewer__nav--prev" aria-label="Previous photo" onClick={() => go(-1)}>
            <IconArrow />
          </button>
          <button type="button" className="viewer__nav viewer__nav--next" aria-label="Next photo" onClick={() => go(1)}>
            <IconArrow />
          </button>
        </>
      )}
    </dialog>
  );
}
