import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { InkdLogo } from './InkdLogo';
import {
  compressCanvasToDataUrl,
  ensureMobileCaptureAuth,
  fetchPendingCaptureSession,
  uploadPhoneCapturePhoto,
} from '../services/clinicDb';

interface MobileCapturePageProps {
  tokenId: string;
  slotHint?: string;
}

const SLOT_LABELS: Record<string, string> = {
  occlusal_upper: 'Upper Arch Photo',
  occlusal_lower: 'Lower Arch Photo',
  frontal_smile: 'Frontal Smile Photo',
  profile_photo: 'Lateral Profile Photo',
  freelab_image: 'Clinical / Lab Image',
  ceph_xray: 'Lateral Cephalogram',
};

async function fastResizeImageFile(
  file: File,
  maxDim = 1280
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  // Prefer hardware-accelerated createImageBitmap when supported (much faster than FileReader + base64 on 12-48MP phone photos)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const cx = c.getContext('2d');
        if (cx) {
          cx.imageSmoothingEnabled = true;
          cx.imageSmoothingQuality = 'high';
          cx.drawImage(bitmap, 0, 0, width, height);
        }
        return { canvas: c, width, height };
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall back to ObjectURL + HTMLImageElement below
    }
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image format. Please retake.'));
      el.src = objUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const cx = c.getContext('2d');
    if (cx) {
      cx.imageSmoothingEnabled = true;
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(img, 0, 0, width, height);
    }
    return { canvas: c, width, height };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export const MobileCapturePage: React.FC<MobileCapturePageProps> = ({
  tokenId,
  slotHint,
}) => {
  const hasSlotHint = Boolean(slotHint && SLOT_LABELS[slotHint]);
  // Instant-ready UI when slot is passed in QR query string; background auth warms in parallel
  const [status, setStatus] = useState<'loading' | 'ready' | 'uploading' | 'sent' | 'expired'>(
    hasSlotHint ? 'ready' : 'loading'
  );
  const [slotName, setSlotName] = useState<string>(
    (slotHint && SLOT_LABELS[slotHint]) || 'Clinical Photo'
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const authWarmupRef = useRef<Promise<unknown> | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Kick off anonymous auth + session verification immediately in background
    const authPromise = ensureMobileCaptureAuth().catch(() => null);
    authWarmupRef.current = authPromise;

    const verify = async () => {
      await authPromise;
      const rec = await fetchPendingCaptureSession(tokenId);
      if (cancelled) return;
      if (!rec || rec.status !== 'pending') {
        setStatus((prev) => (prev === 'sent' || prev === 'uploading' ? prev : 'expired'));
        return;
      }
      setSlotName(SLOT_LABELS[rec.slot] || 'Clinical Photo');
      setStatus((prev) => (prev === 'loading' ? 'ready' : prev));
    };
    void verify();
    return () => {
      cancelled = true;
    };
  }, [tokenId]);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatus('uploading');

    try {
      // Resize on phone CPU in parallel while ensuring background auth completed
      const [{ canvas, width, height }] = await Promise.all([
        fastResizeImageFile(file, 1280),
        authWarmupRef.current || ensureMobileCaptureAuth(),
      ]);

      // ~220 KB JPEG is sharp for clinical framing & lands on chairside screen in ~1.5s
      const compressed = compressCanvasToDataUrl(canvas, 220000);
      if (!compressed) {
        throw new Error('Photo was too large to compress. Please retake.');
      }
      setPreviewUrl(compressed);
      await uploadPhoneCapturePhoto(tokenId, compressed, width, height);
      setStatus('sent');
    } catch (err) {
      setStatus('ready');
      setErrorMsg(
        err instanceof Error ? err.message : 'Upload failed. Please retake.'
      );
    }
  };

  return (
    <div
      data-testid="mobile-capture-page"
      className="min-h-[100dvh] bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-5"
    >
      <div className="max-w-sm w-full rounded-2xl bg-[#0d1424] border border-white/[0.1] p-6 flex flex-col items-center gap-5 text-center shadow-2xl">
        <InkdLogo compact onDarkSurface />

        {status === 'loading' && (
          <div className="py-8 flex flex-col items-center gap-2 text-xs text-slate-300">
            <RefreshCw className="w-6 h-6 animate-spin text-sky-400" />
            <span>Preparing camera link…</span>
          </div>
        )}

        {status === 'expired' && (
          <div className="py-4 flex flex-col items-center gap-2">
            <AlertTriangle className="w-8 h-8 text-amber-400" />
            <h1 className="text-base font-bold">Capture Link Expired</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              This one-time QR link has already been used or expired. Tap &ldquo;Snap via Phone&rdquo; in inKD to generate a fresh code.
            </p>
          </div>
        )}

        {(status === 'ready' || status === 'uploading') && (
          <>
            <div className="flex flex-col gap-1">
              <h1 className="text-base font-bold text-white">{slotName}</h1>
              <p className="text-xs text-slate-400">
                Tap below to snap a photo with your phone camera and send it straight to inKD.
              </p>
            </div>
            {errorMsg && (
              <div className="w-full p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
            <label
              data-testid="mobile-capture-camera-btn"
              className="w-full h-14 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-bold text-sm flex items-center justify-center gap-2.5 cursor-pointer shadow-lg transition-all"
            >
              {status === 'uploading' ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Sending to inKD…</span>
                </>
              ) : (
                <>
                  <Camera className="w-5 h-5" />
                  <span>Open Camera &amp; Snap</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={status === 'uploading'}
                onChange={(e) => void handleFilePicked(e)}
                className="hidden"
              />
            </label>
          </>
        )}

        {status === 'sent' && (
          <div className="py-3 flex flex-col items-center gap-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            <h1 className="text-base font-bold text-white">Sent to inKD</h1>
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Sent clinical photo"
                className="w-44 h-36 object-cover rounded-xl border border-white/[0.12]"
              />
            )}
            <p className="text-xs text-slate-400">
              You can close this tab now—review &amp; approve the crop in inKD.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
