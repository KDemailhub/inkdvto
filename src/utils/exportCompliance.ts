import { PatientGoalCard } from './chairsideShowUtils';

export const MANDATORY_SIMULATION_DISCLAIMER =
  'Illustrative simulation only — actual biological response may vary; not a guarantee of treatment outcome.';

export type PrivacyMaskKind = 'bar' | 'blur' | 'oval';

export interface PrivacyMaskShape {
  id: string;
  kind: PrivacyMaskKind;
  /** Normalized coordinates in [0, 1] relative to image width & height */
  x: number;
  y: number;
  w: number;
  h: number;
}

export function clampPrivacyMask(mask: PrivacyMaskShape): PrivacyMaskShape {
  const minW = 0.06;
  const minH = 0.04;
  const w = Math.max(minW, Math.min(1, Number.isFinite(mask.w) ? mask.w : 0.36));
  const h = Math.max(minH, Math.min(1, Number.isFinite(mask.h) ? mask.h : 0.14));
  const x = Math.max(0, Math.min(1 - w, Number.isFinite(mask.x) ? mask.x : 0.32));
  const y = Math.max(0, Math.min(1 - h, Number.isFinite(mask.y) ? mask.y : 0.22));
  return {
    ...mask,
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    w: Number(w.toFixed(4)),
    h: Number(h.toFixed(4)),
  };
}

export function createDefaultPrivacyMask(
  kind: PrivacyMaskKind,
  index = 0
): PrivacyMaskShape {
  const offset = (index % 4) * 0.04;
  return clampPrivacyMask({
    id: `mask_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    x: kind === 'oval' ? 0.34 + offset : 0.28 + offset,
    y: 0.22 + offset,
    w: kind === 'oval' ? 0.32 : 0.42,
    h: kind === 'oval' ? 0.16 : 0.11,
  });
}

/**
 * Formats patient identity string honoring the Anonymize / Case-ID Only export rule.
 */
export function resolveExportPatientLabel(params: {
  patientName?: string;
  caseNumber?: string;
  anonymize: boolean;
}): string {
  const caseId = params.caseNumber?.trim() || 'CASE-LOCAL';
  if (params.anonymize) {
    return `Case ID: ${caseId} (De-Identified)`;
  }
  const name = params.patientName?.trim();
  if (name && params.caseNumber?.trim()) {
    return `${name} · ${params.caseNumber.trim()}`;
  }
  return name || `Case ID: ${caseId}`;
}

export function resolveExportFilenamePrefix(params: {
  patientName?: string;
  caseNumber?: string;
  anonymize: boolean;
}): string {
  const raw = params.anonymize
    ? params.caseNumber?.trim() || 'case-deidentified'
    : params.patientName?.trim() || params.caseNumber?.trim() || 'inkd-simulation';
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'inkd-simulation';
}

/**
 * Draws drag-and-drop privacy masks (solid bar, pixelated blur, or oval) and an optional
 * clean legal simulation disclaimer footer directly onto an exported HTMLCanvasElement.
 */
export function renderCanvasWithCompliance(
  sourceCanvas: HTMLCanvasElement,
  options: {
    includeDisclaimer?: boolean;
    disclaimerText?: string;
    masks?: PrivacyMaskShape[];
    brandLabel?: string;
  }
): HTMLCanvasElement {
  const includeDisclaimer = options.includeDisclaimer !== false;
  const masks = options.masks ?? [];
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const footerH = includeDisclaimer ? Math.max(30, Math.round(srcH * 0.048)) : 0;

  const out = document.createElement('canvas');
  out.width = srcW;
  out.height = srcH + footerH;
  const cx = out.getContext('2d');
  if (!cx) return out;

  cx.drawImage(sourceCanvas, 0, 0, srcW, srcH);

  // Render privacy mask shapes over the image region
  for (const rawMask of masks) {
    const m = clampPrivacyMask(rawMask);
    const rx = Math.round(m.x * srcW);
    const ry = Math.round(m.y * srcH);
    const rw = Math.max(6, Math.round(m.w * srcW));
    const rh = Math.max(6, Math.round(m.h * srcH));

    cx.save();
    if (m.kind === 'blur') {
      // Deterministic heavy mosaic pixelation (safe across all browsers without CSS filter bugs)
      const pixelW = Math.max(4, Math.min(18, Math.round(rw / 12)));
      const pixelH = Math.max(3, Math.min(14, Math.round(rh / 10)));
      const tmp = document.createElement('canvas');
      tmp.width = pixelW;
      tmp.height = pixelH;
      const tcx = tmp.getContext('2d');
      if (tcx) {
        tcx.drawImage(sourceCanvas, rx, ry, rw, rh, 0, 0, pixelW, pixelH);
        cx.imageSmoothingEnabled = false;
        cx.drawImage(tmp, 0, 0, pixelW, pixelH, rx, ry, rw, rh);
        cx.imageSmoothingEnabled = true;
      }
      cx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      cx.lineWidth = 1.5;
      cx.strokeRect(rx, ry, rw, rh);
    } else if (m.kind === 'oval') {
      cx.fillStyle = '#090d16';
      cx.beginPath();
      cx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      cx.fill();
    } else {
      cx.fillStyle = '#090d16';
      cx.fillRect(rx, ry, rw, rh);
    }
    cx.restore();
  }

  // Render clean, non-intrusive legal disclaimer footer
  if (includeDisclaimer && footerH > 0) {
    cx.fillStyle = '#0b1220';
    cx.fillRect(0, srcH, srcW, footerH);
    cx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    cx.fillRect(0, srcH, srcW, 1);

    const fontSize = Math.max(10, Math.min(14, Math.round(footerH * 0.36)));
    cx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    cx.fillStyle = '#cbd5e1';
    cx.textBaseline = 'middle';
    const text = options.disclaimerText || MANDATORY_SIMULATION_DISCLAIMER;
    const brand = options.brandLabel || 'inKD';
    const fullLine = `${brand} · ${text}`;
    cx.fillText(fullLine, 12, srcH + footerH / 2, srcW - 24);
  }

  return out;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PatientTakeHomeSummaryInput {
  clinicName: string;
  doctorName: string;
  patientName?: string;
  caseNumber?: string;
  dateLabel?: string;
  anonymize: boolean;
  includeDisclaimer: boolean;
  includeSignatureBlock: boolean;
  logoHref?: string;
  beforeImageDataUrl?: string | null;
  afterImageDataUrl?: string | null;
  goals: PatientGoalCard[];
  optionsComparison?: Array<{
    name: string;
    summary: string;
    isRecommended?: boolean;
  }>;
  milestones?: Array<{
    phase: string;
    timeframe: string;
    detail: string;
  }>;
}

/**
 * Generates a self-contained, 1-page printable & shareable Patient Take-Home Summary HTML
 * designed for high treatment acceptance, family discussion, and medico-legal clarity.
 */
export function buildPatientTakeHomeSummaryHtml(
  input: PatientTakeHomeSummaryInput
): string {
  const patientHeader = resolveExportPatientLabel({
    patientName: input.patientName,
    caseNumber: input.caseNumber,
    anonymize: input.anonymize,
  });
  const dateStr =
    input.dateLabel ||
    new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const milestones = input.milestones?.length
    ? input.milestones
    : [
        {
          phase: 'Phase 1 · Gentle Alignment',
          timeframe: 'Months 1–6',
          detail: 'Ease crowding, refine tooth angles, and establish arch symmetry.',
        },
        {
          phase: 'Phase 2 · Bite & Profile Balance',
          timeframe: 'Months 7–14',
          detail: 'Coordinate upper and lower arches for comfortable bite and lip harmony.',
        },
        {
          phase: 'Phase 3 · Detailing & Retention',
          timeframe: 'Final Months + Retainers',
          detail: 'Fine-tune smile aesthetics and protect your new alignment long-term.',
        },
      ];

  const optionsHtml =
    input.optionsComparison && input.optionsComparison.length > 0
      ? `
      <section class="section">
        <h2>Treatment Options Discussed</h2>
        <div class="options-grid">
          ${input.optionsComparison
            .slice(0, 2)
            .map(
              (opt, idx) => `
            <div class="option-card ${opt.isRecommended ? 'option-featured' : ''}">
              <div class="option-tag">Option ${idx === 0 ? 'A' : 'B'}${
                opt.isRecommended ? ' · Selected Plan' : ''
              }</div>
              <div class="option-title">${escapeHtml(opt.name)}</div>
              <p class="option-desc">${escapeHtml(opt.summary)}</p>
            </div>`
            )
            .join('')}
        </div>
      </section>`
      : '';

  const imagesHtml =
    input.beforeImageDataUrl && input.afterImageDataUrl
      ? `
      <div class="plate-grid">
        <div class="plate-card">
          <div class="plate-label">Current (Before)</div>
          <img src="${input.beforeImageDataUrl}" alt="Current baseline" />
        </div>
        <div class="plate-card plate-after">
          <div class="plate-label plate-label-after">Simulated Preview (After)</div>
          <img src="${input.afterImageDataUrl}" alt="Simulated treatment preview" />
        </div>
      </div>`
      : input.afterImageDataUrl
      ? `
      <div class="plate-single">
        <div class="plate-card plate-after">
          <div class="plate-label plate-label-after">Simulated Treatment Preview</div>
          <img src="${input.afterImageDataUrl}" alt="Simulated treatment preview" />
        </div>
      </div>`
      : '';

  const logoHtml = input.logoHref
    ? `<img src="${escapeHtml(input.logoHref)}" alt="Clinic Logo" class="brand-logo" />`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Smile Preview Summary — ${escapeHtml(patientHeader)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #0f172a;
    background: #f8fafc;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet {
    max-width: 820px;
    margin: 16px auto;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 24px 28px;
    box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 14px;
    border-bottom: 2px solid #e2e8f0;
  }
  .brand-wrap { display: flex; align-items: center; gap: 12px; }
  .brand-logo { width: 42px; height: 42px; border-radius: 10px; object-fit: contain; }
  .clinic-name { font-size: 18px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; }
  .clinic-sub { font-size: 12px; color: #475569; margin-top: 2px; }
  .patient-meta { text-align: right; font-size: 12px; color: #334155; line-height: 1.5; }
  .patient-meta strong { color: #0284c7; font-size: 13px; }
  .hero-title { margin: 16px 0 4px; font-size: 19px; font-weight: 800; color: #0f172a; }
  .hero-sub { margin: 0 0 14px; font-size: 12.5px; color: #475569; }
  .plate-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
  .plate-single { margin-bottom: 16px; }
  .plate-card {
    border: 1px solid #cbd5e1;
    border-radius: 12px;
    overflow: hidden;
    background: #060911;
  }
  .plate-after { border-color: #0284c7; }
  .plate-label {
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    background: #1e293b;
    color: #e2e8f0;
  }
  .plate-label-after { background: #0284c7; color: #ffffff; }
  .plate-card img { display: block; width: 100%; max-height: 230px; object-fit: contain; }
  .section { margin-top: 14px; }
  .section h2 {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #0284c7;
  }
  .goals-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .goal-card {
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
  }
  .goal-title { font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 4px; }
  .goal-sub { font-size: 11.5px; color: #475569; line-height: 1.45; margin: 0; }
  .options-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .option-card {
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid #cbd5e1;
    background: #ffffff;
  }
  .option-featured { border-color: #0284c7; background: #f0f9ff; }
  .option-tag { font-size: 10.5px; font-weight: 700; color: #0284c7; text-transform: uppercase; }
  .option-title { font-size: 13.5px; font-weight: 700; margin: 3px 0; }
  .option-desc { font-size: 11.5px; color: #475569; margin: 0; line-height: 1.45; }
  .milestones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .milestone {
    padding: 9px 11px;
    border-radius: 10px;
    border-left: 3px solid #10b981;
    background: #f8fafc;
  }
  .ms-phase { font-size: 12px; font-weight: 700; color: #0f172a; }
  .ms-time { font-size: 11px; font-weight: 600; color: #059669; margin: 2px 0 4px; }
  .ms-detail { font-size: 11px; color: #475569; margin: 0; line-height: 1.4; }
  .disclaimer {
    margin-top: 14px;
    padding: 9px 12px;
    border-radius: 8px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    font-size: 11px;
    color: #92400e;
    line-height: 1.45;
  }
  .sig-box {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px dashed #cbd5e1;
    display: grid;
    grid-template-columns: 1.4fr 1fr 0.7fr;
    gap: 16px;
    font-size: 11px;
    color: #475569;
  }
  .sig-line {
    border-bottom: 1px solid #94a3b8;
    height: 22px;
    margin-bottom: 4px;
  }
  .print-bar { text-align: right; max-width: 820px; margin: 12px auto 0; }
  .print-btn {
    padding: 8px 16px;
    border-radius: 10px;
    border: none;
    background: #0284c7;
    color: #fff;
    font-weight: 700;
    font-size: 12px;
    cursor: pointer;
  }
  @media print {
    body { background: #ffffff; }
    .sheet { margin: 0; border: none; box-shadow: none; padding: 0; }
    .print-bar { display: none; }
  }
</style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Print / Save as 1-Page PDF</button>
  </div>
  <main class="sheet">
    <header class="header">
      <div class="brand-wrap">
        ${logoHtml}
        <div>
          <div class="clinic-name">${escapeHtml(input.clinicName || 'inKD Orthodontic Studio')}</div>
          <div class="clinic-sub">Prepared by ${escapeHtml(input.doctorName || 'Treating Orthodontist')}</div>
        </div>
      </div>
      <div class="patient-meta">
        <div><strong>${escapeHtml(patientHeader)}</strong></div>
        <div>Date: ${escapeHtml(dateStr)}</div>
      </div>
    </header>

    <h1 class="hero-title">Your Personalized Smile &amp; Profile Preview</h1>
    <p class="hero-sub">A visual summary of your consultation to review comfortably at home with family.</p>

    ${imagesHtml}

    <section class="section">
      <h2>Your Key Treatment Goals</h2>
      <div class="goals-grid">
        ${input.goals
          .slice(0, 3)
          .map(
            (g) => `
          <div class="goal-card">
            <div class="goal-title">${escapeHtml(g.title)}</div>
            <p class="goal-sub">${escapeHtml(g.subtitle)}</p>
          </div>`
          )
          .join('')}
      </div>
    </section>

    ${optionsHtml}

    <section class="section">
      <h2>Estimated Treatment Milestones</h2>
      <div class="milestones">
        ${milestones
          .map(
            (m) => `
          <div class="milestone">
            <div class="ms-phase">${escapeHtml(m.phase)}</div>
            <div class="ms-time">${escapeHtml(m.timeframe)}</div>
            <p class="ms-detail">${escapeHtml(m.detail)}</p>
          </div>`
          )
          .join('')}
      </div>
    </section>

    ${
      input.includeDisclaimer
        ? `<div class="disclaimer"><strong>Simulation Notice:</strong> ${escapeHtml(
            MANDATORY_SIMULATION_DISCLAIMER
          )}</div>`
        : ''
    }

    ${
      input.includeSignatureBlock
        ? `<div class="sig-box">
            <div>
              <div class="sig-line"></div>
              <div>Patient / Parent Acknowledgment (Simulation Viewed)</div>
            </div>
            <div>
              <div class="sig-line"></div>
              <div>Clinician Signature</div>
            </div>
            <div>
              <div class="sig-line"></div>
              <div>Date</div>
            </div>
          </div>`
        : ''
    }
  </main>
</body>
</html>`;
}
