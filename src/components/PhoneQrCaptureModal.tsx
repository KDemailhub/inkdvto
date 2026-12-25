import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Smartphone, X, ShieldOff, RefreshCw, Copy, Check } from 'lucide-react';
import {
  CaseAssetType,
  createPhoneCaptureSession,
  deletePhoneCaptureSession,
  getPublicClinicDomain,
  subscribePhoneCaptureSession,
} from '../services/clinicDb';
import {
  buildPhoneCaptureQrUrl,
  resolvePublicClinicOrigin,
} from '../utils/publicDomainUtils';

export interface PhoneQrCaptureModalProps {
  open: boolean;
  ownerUid: string | null;
  slot: CaseAssetType;
  slotLabel: string;
  localOnlyMode: boolean;
  onClose: () => void;
  onPhotoReceived: (dataUrl: string) => void;
}

export const PhoneQrCaptureModal: React.FC<PhoneQrCaptureModalProps> = ({
  open,
  ownerUid,
  slot,
  slotLabel,
  localOnlyMode,
  onClose,
  onPhotoReceived,
}) => {
  const [tokenId, setTokenId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [captureUrl, setCaptureUrl] = useState<string>('');
  const [displayHost, setDisplayHost] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!open || localOnlyMode || !ownerUid) {
      setTokenId(null);
      setQrDataUrl(null);
      setCaptureUrl('');
      setDisplayHost('');
      setError(null);
      return;
    }

    let cancelled = false;
    let activeToken: string | null = null;
    let unsubscribe: (() => void) | null = null;

    const start = async () => {
      try {
        setError(null);
        const [created, configuredDomain] = await Promise.all([
          createPhoneCaptureSession(ownerUid, slot),
          getPublicClinicDomain(),
        ]);
        if (cancelled) {
          void deletePhoneCaptureSession(created.tokenId);
          return;
        }
        activeToken = created.tokenId;
        setTokenId(created.tokenId);
        const url = buildPhoneCaptureQrUrl({
          tokenId: created.tokenId,
          slot,
          configuredDomain,
          currentOrigin: window.location.origin,
        });
        const cleanOrigin = resolvePublicClinicOrigin({
          configuredDomain,
          currentOrigin: window.location.origin,
        });
        setDisplayHost(cleanOrigin.replace(/^https?:\/\//i, ''));
        setCaptureUrl(url);
        const svgUrl = await QRCode.toDataURL(url, {
          width: 240,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        if (!cancelled) setQrDataUrl(svgUrl);

        unsubscribe = subscribePhoneCaptureSession(
          created.tokenId,
          (rec) => {
            if (cancelled) return;
            void deletePhoneCaptureSession(created.tokenId);
            onPhotoReceived(rec.dataUrl);
          },
          () => {
            if (!cancelled) {
              setError('Lost connection while waiting for phone photo.');
            }
          }
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not start phone camera link.'
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      unsubscribe?.();
      if (activeToken) {
        void deletePhoneCaptureSession(activeToken);
      }
    };
  }, [open, localOnlyMode, ownerUid, slot, onPhotoReceived]);

  if (!open) return null;

  const handleCopyLink = async () => {
    if (!captureUrl) return;
    try {
      await navigator.clipboard.writeText(captureUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard rejection
    }
  };

  return (
    <div
      data-testid="phone-qr-capture-modal"
      className="fixed inset-0 z-50 bg-slate-900/70 dark:bg-[#04070e]/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0b111d] border border-slate-200 dark:border-white/[0.12] shadow-2xl p-5 flex flex-col gap-4 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/20 text-sky-600 dark:text-sky-300 flex items-center justify-center">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Snap via Phone Camera</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Target: {slotLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close QR phone capture"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {localOnlyMode || !ownerUid ? (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 flex flex-col gap-2 text-xs text-emerald-900 dark:text-emerald-200">
            <div className="font-bold flex items-center gap-1.5">
              <ShieldOff className="w-4 h-4" />
              <span>Zero-Cloud Local-Only Mode Active</span>
            </div>
            <p className="leading-relaxed opacity-90">
              QR phone relay uses a temporary 10-minute cloud bridge and is disabled while Local-Only Mode is active. Use direct file or camera upload on this device instead.
            </p>
          </div>
        ) : error ? (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Scan with phone camera to capture patient photo"
                  className="w-52 h-52 block"
                />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin text-sky-600" />
                </div>
              )}
            </div>
            <p className="text-xs text-center text-slate-600 dark:text-slate-300 leading-relaxed">
              Scan with any phone camera to snap a photo straight into the Auto-Crop preview—no AirDrop, WhatsApp, or cables.
            </p>
            {displayHost && (
              <div
                data-testid="qr-capture-domain-badge"
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-[11px] font-mono text-slate-700 dark:text-slate-200"
              >
                {displayHost}
              </div>
            )}
            <div className="flex items-center gap-2 text-[11px] text-sky-700 dark:text-sky-300 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Waiting for photo (auto-deletes on receipt · 10 min link)</span>
            </div>
            {tokenId && (
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Link Copied' : 'Copy Capture Link'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
