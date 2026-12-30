"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";
import { canUseCamera, type QrReader } from "@/lib/tickets/qr-reader";

/** Scans tickets with the camera and hands each code to `onCode`. `createReader` gets the QR reader (lib/tickets/qr-reader.ts). */
export function TicketScanner({ createReader, onCode }: { createReader: () => Promise<QrReader>; onCode: (code: string) => void }) {
  const copy = CHECK_IN_COPY[useLocale()];
  const { cameraBlocked, noReader } = copy;
  const [scanning, setScanning] = useState(false);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const found = useEffectEvent(onCode);
  // Fetch the reader (jsQR downloads only where it's needed) while the browser asks for the camera.
  const loadReader = useEffectEvent(createReader);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let reader: QrReader | undefined;

    const look = async () => {
      if (stopped || !video.current || !reader) return;
      // A frame that can't be read (the video is still starting) is just "no code yet".
      const code = await reader.read(video.current).catch(() => null);
      if (stopped) return;
      if (code) found(code);
      // Give the host a moment to read the result before the next scan.
      timer = setTimeout(look, code ? 1500 : 250);
    };

    const loading = loadReader();
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (media) => {
        stream = media;
        if (stopped || !video.current) {
          // Scanning stopped while the browser was asking for the camera: let it go again.
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = media;
        await video.current.play();
        try {
          reader = await loading;
        } catch {
          // The reader didn't load (offline, say): typing the code still works.
          if (!stopped) {
            setCameraProblem(noReader);
            setScanning(false);
          }
          return;
        }
        void look();
      })
      .catch(() => {
        if (stopped) return;
        setCameraProblem(cameraBlocked);
        setScanning(false);
      });
    // Never leave a failed download unhandled when the camera was refused first.
    loading.catch(() => {});

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [scanning, cameraBlocked, noReader]);

  return (
    <>
      <ActionButton
        variant={scanning ? "quiet" : "primary"}
        className="md:justify-self-start"
        onClick={() => {
          if (!scanning && !canUseCamera()) return setCameraProblem(copy.noCamera);
          setCameraProblem(null);
          setScanning((on) => !on);
        }}
      >
        {scanning ? copy.stopScan : copy.scan}
      </ActionButton>
      {scanning ? (
        <div className="grid gap-2">
          <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-lg bg-ink object-cover" />
          <p className="text-base text-muted">{copy.scanning}</p>
        </div>
      ) : null}
      {cameraProblem ? <p className="text-base text-muted">{cameraProblem}</p> : null}
    </>
  );
}
