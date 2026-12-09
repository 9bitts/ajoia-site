"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  COVER_ZOOM_MAX,
  COVER_ZOOM_MIN,
  coverLayout,
  focusFromOffset,
  outputSize,
  sourceRect,
} from "@/lib/cover-frame";

type Props = {
  file: File;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
};

export function CoverCrop({ file, busy, error, onCancel, onConfirm }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [src, setSrc] = useState("");
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const [failed, setFailed] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    setNatural({ w: 0, h: 0 });
    setZoom(1);
    setFocus({ x: 0.5, y: 0.5 });
    setFailed(false);
    setLocalError("");
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrame({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [src, failed]);

  const layout = coverLayout(frame.w, frame.h, natural.w, natural.h, zoom, focus.x, focus.y);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((current) =>
        Math.min(COVER_ZOOM_MAX, Math.max(COVER_ZOOM_MIN, current + (event.deltaY < 0 ? 0.08 : -0.08))),
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [src, failed]);

  function moveZoom(next: number) {
    setZoom(Math.min(COVER_ZOOM_MAX, Math.max(COVER_ZOOM_MIN, next)));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (busy || !layout) return;
    drag.current = { x: event.clientX, y: event.clientY, ox: layout.offsetX, oy: layout.offsetY };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // O arraste segue pelos eventos do quadro quando a captura não está disponível.
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || !layout) return;
    const offsetX = Math.min(0, Math.max(frame.w - layout.dispW, start.ox + event.clientX - start.x));
    const offsetY = Math.min(0, Math.max(frame.h - layout.dispH, start.oy + event.clientY - start.y));
    setFocus(focusFromOffset(frame.w, frame.h, layout.dispW, layout.dispH, offsetX, offsetY));
  }

  function onPointerUp() {
    drag.current = null;
  }

  async function confirm() {
    const image = imageRef.current;
    if (!image || !layout || failed) return;
    const rect = sourceRect(frame.w, frame.h, natural.w, natural.h, layout.offsetX, layout.offsetY, layout.scale);
    const size = outputSize(rect.w);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setLocalError("Não foi possível ajustar a foto.");
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) {
      setLocalError("Não foi possível ajustar a foto.");
      return;
    }
    onConfirm(new File([blob], "capa.jpg", { type: "image/jpeg" }));
  }

  const message = localError || error;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="cover-crop-title">
      <div className="mx-auto max-w-3xl border border-white/15 bg-[#0c0c0e] p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p id="cover-crop-title" className="font-display text-2xl text-white">
              Ajustar foto
            </p>
            <p className="mt-1 text-sm text-mist-muted">
              Arraste a foto para escolher o que fica na capa. O recorte é 16:10, com até 1600 × 1000 pixels, já comprimido.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="text-xs uppercase tracking-[0.14em] text-mist-dim hover:text-white disabled:opacity-50"
          >
            Fechar
          </button>
        </div>

        {failed ? (
          <p className="border border-white/10 px-4 py-8 text-sm text-red-300">
            O navegador não abriu esta foto. Use JPG, PNG ou WebP.
          </p>
        ) : (
          <div
            ref={frameRef}
            className="relative aspect-[16/10] w-full cursor-grab touch-none select-none overflow-hidden bg-black active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={imageRef}
                src={src}
                alt=""
                draggable={false}
                onLoad={(event) => {
                  const img = event.currentTarget;
                  setNatural({ w: img.naturalWidth, h: img.naturalHeight });
                }}
                onError={() => setFailed(true)}
                className={`absolute left-0 top-0 max-w-none select-none ${layout ? "" : "invisible"}`}
                style={
                  layout
                    ? {
                        width: layout.dispW,
                        height: layout.dispH,
                        transform: `translate(${layout.offsetX}px, ${layout.offsetY}px)`,
                      }
                    : undefined
                }
              />
            )}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.28) 1px, transparent 1px)",
                backgroundSize: "33.333% 100%, 100% 33.333%",
              }}
            />
          </div>
        )}

        {!failed && (
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              aria-label="Afastar"
              disabled={busy || zoom <= COVER_ZOOM_MIN}
              onClick={() => moveZoom(Math.round((zoom - 0.1) * 100) / 100)}
              className="inline-flex h-11 w-11 items-center justify-center border border-white/20 text-lg text-white disabled:opacity-40"
            >
              −
            </button>
            <input
              type="range"
              min={COVER_ZOOM_MIN}
              max={COVER_ZOOM_MAX}
              step={0.01}
              value={zoom}
              aria-label="Aproximar"
              disabled={busy}
              onChange={(event) => moveZoom(Number(event.target.value))}
              className="min-h-11 w-full accent-white"
            />
            <button
              type="button"
              aria-label="Aproximar"
              disabled={busy || zoom >= COVER_ZOOM_MAX}
              onClick={() => moveZoom(Math.round((zoom + 0.1) * 100) / 100)}
              className="inline-flex h-11 w-11 items-center justify-center border border-white/20 text-lg text-white disabled:opacity-40"
            >
              +
            </button>
          </div>
        )}

        {message && <p className="mt-3 text-sm text-red-300">{message}</p>}
        {busy && <p className="mt-3 text-xs text-mist-dim">Enviando imagem…</p>}

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy || failed || !layout}
            onClick={() => void confirm()}
            className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
          >
            Usar este enquadramento
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex min-h-11 items-center border border-white/20 px-4 text-xs uppercase tracking-[0.14em] text-mist hover:text-white disabled:opacity-50"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
