import {
  CEPH_SECTIONS,
  PHOTO_SECTION,
  NORM_PACKS,
  CephWorkspaceState,
  CephVtoPlanData,
  NormPackId,
  PhotoOverlayTransform,
  computeCephMeasurements,
  computePhotoMeasurements,
  evaluateMeasurement,
  generateClinicalSummary,
  DEFAULT_PHOTO_TRANSFORM,
  DEFAULT_TRACE_LAYERS,
  DEFAULT_CEPH_VTO_PLAN,
} from './cephMath';
import { Point2D } from './orthoMath';
import { computeCephVto } from './cephVto';

export interface CephPatientMeta {
  patientName: string;
  age: string;
  sex: string;
  recordId: string;
  clinicianName?: string;
}

export interface CephReportExportOptions {
  includeSummary: boolean;
  includeTracedCeph: boolean;
  includeSimBeforeAfter: boolean;
  includeVtoSuperimposition: boolean;
  includeCompositeCeph: boolean;
  includeArnettTvl: boolean;
  includePhotographic: boolean;
  includeVtoMetrics: boolean;
  includeClinicianNotes: boolean;
  selectedScenarioIds?: string[];
}

export const DEFAULT_CEPH_REPORT_EXPORT_OPTIONS: CephReportExportOptions = {
  includeSummary: true,
  includeTracedCeph: true,
  includeSimBeforeAfter: true,
  includeVtoSuperimposition: false,
  includeCompositeCeph: true,
  includeArnettTvl: true,
  includePhotographic: true,
  includeVtoMetrics: true,
  includeClinicianNotes: true,
};

export interface CephScenarioSimPlate {
  scenarioId: string;
  name: string;
  kind: 'baseline' | 'visit' | 'plan';
  visitDate?: string;
  note?: string;
  movements: string[];
  simDataUrl: string;
}

export interface CephReportVisualPlates {
  tracedCephDataUrl?: string | null;
  simBeforeDataUrl?: string | null;
  simAfterDataUrl?: string | null;
  vtoSuperimpositionDataUrl?: string | null;
  /** Per-scenario facial/profile morph simulation blends for multi-scenario exports */
  scenarioSimPlates?: CephScenarioSimPlate[];
}

export interface CephScenarioExportEntry {
  id: string;
  name: string;
  kind: 'baseline' | 'visit' | 'plan';
  visitDate?: string;
  note?: string;
  vtoPlan?: CephVtoPlanData;
  landmarks?: Record<string, Point2D>;
  photoLandmarks?: Record<string, Point2D>;
  photoTransform?: PhotoOverlayTransform;
  calibrationMm?: number | null;
}

/**
 * Resolves which saved scenarios should be included in multi-scenario tables and
 * visual simulation galleries. Respects explicit empty selection (`[]`).
 */
export function resolveChosenExportScenarios(
  scenarios: CephScenarioExportEntry[],
  selectedScenarioIds?: string[]
): CephScenarioExportEntry[] {
  if (selectedScenarioIds !== undefined) {
    return scenarios.filter((s) => selectedScenarioIds.includes(s.id));
  }
  return scenarios.length > 1 ? scenarios : [];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeDataImageUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

function formatMeasured(value: number | null | undefined, unit: string): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = unit === 'mm' && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)} ${unit}`;
}

function formatVertBadge(val: number): string {
  return `${val > 0 ? '↑+' : '↓−'}${Math.abs(val).toFixed(1)} mm`;
}

export function describeVtoMovements(plan?: CephVtoPlanData): string[] {
  if (!plan || !plan.enabled) return [];
  const items: string[] = [];
  if (Math.abs(plan.u1ApMm) > 0.05) {
    items.push(`U1 AP ${plan.u1ApMm > 0 ? '+' : ''}${plan.u1ApMm.toFixed(1)} mm`);
  }
  if (Math.abs(plan.u1VertMm) > 0.05) {
    items.push(`U1 Vert ${formatVertBadge(plan.u1VertMm)}`);
  }
  if (Math.abs(plan.u1TorqueDeg) > 0.05) {
    items.push(`U1 Torque ${plan.u1TorqueDeg > 0 ? '+' : ''}${plan.u1TorqueDeg.toFixed(0)}°`);
  }
  if (Math.abs(plan.l1ApMm) > 0.05) {
    items.push(`L1 AP ${plan.l1ApMm > 0 ? '+' : ''}${plan.l1ApMm.toFixed(1)} mm`);
  }
  if (Math.abs(plan.l1VertMm || 0) > 0.05) {
    items.push(`L1 Vert ${formatVertBadge(plan.l1VertMm || 0)}`);
  }
  if (Math.abs(plan.l1TorqueDeg) > 0.05) {
    items.push(`L1 Torque ${plan.l1TorqueDeg > 0 ? '+' : ''}${plan.l1TorqueDeg.toFixed(0)}°`);
  }
  if (Math.abs(plan.mandAutorotDeg) > 0.05) {
    items.push(`Mand Autorot ${plan.mandAutorotDeg > 0 ? '+' : ''}${plan.mandAutorotDeg.toFixed(1)}°`);
  }
  if (Math.abs(plan.lefortApMm) > 0.05) {
    items.push(`Le Fort I AP ${plan.lefortApMm > 0 ? '+' : ''}${plan.lefortApMm.toFixed(1)} mm`);
  }
  if (Math.abs(plan.lefortVertMm) > 0.05) {
    items.push(`Le Fort I Vert ${formatVertBadge(plan.lefortVertMm)}`);
  }
  if (Math.abs(plan.bssoApMm) > 0.05) {
    items.push(`BSSO AP ${plan.bssoApMm > 0 ? '+' : ''}${plan.bssoApMm.toFixed(1)} mm`);
  }
  if (Math.abs(plan.bssoVertMm || 0) > 0.05) {
    items.push(`BSSO Vert ${formatVertBadge(plan.bssoVertMm || 0)}`);
  }
  if (Math.abs(plan.genioApMm) > 0.05) {
    items.push(`Genio AP ${plan.genioApMm > 0 ? '+' : ''}${plan.genioApMm.toFixed(1)} mm`);
  }
  if (Math.abs(plan.genioVertMm || 0) > 0.05) {
    items.push(`Genio Vert ${formatVertBadge(plan.genioVertMm || 0)}`);
  }
  if ((plan.growthYears || 0) > 0.05) {
    const pat =
      plan.growthPattern === 'anterior'
        ? 'Anterior/Hypo'
        : plan.growthPattern === 'posterior'
        ? 'Posterior/Hyper'
        : 'Balanced';
    items.push(`Growth +${(plan.growthYears || 0).toFixed(1)} yrs (${pat})`);
  }
  return items;
}

export function buildPlainTextClinicalSummary(
  state: CephWorkspaceState,
  meta: CephPatientMeta
): string {
  const ceph = computeCephMeasurements(state.landmarks, state.calibrationMm);
  const photo = computePhotoMeasurements(
    state.landmarks,
    state.photoLandmarks,
    state.calibrationMm,
    {
      photoCalibrationMm: state.photoCalibrationMm,
      photoTransform: state.photoTransform,
    }
  );
  const vto = computeCephVto(
    state.landmarks,
    state.calibrationMm,
    state.vto,
    state.normPack
  );
  const summaryLines = generateClinicalSummary(
    ceph.values,
    photo.values,
    state.normPack,
    ceph.calibrated
  );
  const pack = NORM_PACKS[state.normPack];

  const lines: string[] = [
    'inKD Cephalometric & Photographic Report — Dr. Kartik Dholakia',
    `Patient: ${meta.patientName || 'Unnamed'} | Age: ${meta.age || '—'} | Sex: ${meta.sex || '—'} | Record: ${meta.recordId || '—'}`,
    `Norm Pack: ${pack.label} | Calibration: ${ceph.calibrated && state.calibrationMm ? `Applied (${state.calibrationMm} mm)` : 'Uncalibrated (angular & % only)'}`,
    '',
    'CLINICAL IMPRESSION:',
    ...summaryLines.map((s) => `• ${s}`),
  ];

  const keyHighlights = [
    'SNA',
    'SNB',
    'ANB',
    'Wits',
    'FMA',
    'SNGoGn',
    'Jarabak',
    'U1SN',
    'IMPA',
    'Interincisal',
    'ULE',
    'LLE',
    'Nasolabial',
  ];
  const allCephParams = CEPH_SECTIONS.flatMap((s) => s.rows);
  lines.push('', 'KEY CEPHALOMETRIC VALUES:');
  for (const k of keyHighlights) {
    const p = allCephParams.find((row) => row.key === k);
    if (!p) continue;
    const ev = evaluateMeasurement(p, ceph.values[k], state.normPack, ceph.calibrated);
    if (ev.value === null) continue;
    const flag =
      ev.status === 'high'
        ? '[HIGH]'
        : ev.status === 'low'
        ? '[LOW]'
        : ev.status === 'borderline_high' || ev.status === 'borderline_low'
        ? '[BORDERLINE]'
        : '[NORMAL]';
    lines.push(
      `  ${p.label}: ${ev.value.toFixed(1)}${p.unit} (Norm ${ev.normTxt}) ${flag} — ${ev.interpretation}`
    );
  }

  if (vto.active) {
    const mv = describeVtoMovements(state.vto);
    if (Math.abs(vto.coupledLeFortAutorotDeg) >= 0.1) {
      mv.push(
        `Coupled Mand Autorot ${vto.coupledLeFortAutorotDeg > 0 ? '+' : '−'}${Math.abs(
          vto.coupledLeFortAutorotDeg
        ).toFixed(1)}°`
      );
    }
    lines.push('', `VISUAL TREATMENT OBJECTIVE (VTO): ${mv.join(' · ')}`);
    for (const row of vto.comparisonRows) {
      if (row.t1 === null || row.t2 === null || row.delta === null) continue;
      const dSign = row.delta > 0 ? '+' : '';
      lines.push(
        `  ${row.label}: ${row.t1.toFixed(1)}${row.unit} -> ${row.t2.toFixed(1)}${row.unit} (${dSign}${row.delta.toFixed(1)}${row.unit})`
      );
    }
  }

  const photoComputed = PHOTO_SECTION.rows
    .map((p) => evaluateMeasurement(p, photo.values[p.key], state.normPack, photo.calibrated))
    .filter((ev) => ev.value !== null);

  if (photoComputed.length > 0) {
    lines.push('', 'PHOTOGRAPHIC ANALYSIS:');
    for (const ev of photoComputed) {
      const flag =
        ev.status === 'high'
          ? '[HIGH]'
          : ev.status === 'low'
          ? '[LOW]'
          : ev.status === 'borderline_high' || ev.status === 'borderline_low'
          ? '[BORDERLINE]'
          : '[NORMAL]';
      lines.push(
        `  ${ev.param.label}: ${ev.value!.toFixed(1)}${ev.param.unit} (Norm ${ev.normTxt}) ${flag}`
      );
    }
  }

  if (state.caseNotes.trim()) {
    lines.push('', 'CLINICAL NOTES:', state.caseNotes.trim());
  }

  return lines.join('\n');
}

export interface BuildReportParams {
  state: CephWorkspaceState;
  meta: CephPatientMeta;
  /** Backwards-compatible single snapshot field */
  tracedImageDataUrl?: string | null;
  /** Multi-plate visual snapshots for Tracings, Before/After Simulation, and VTO Superimposition */
  visualPlates?: CephReportVisualPlates;
  /** Backwards-compatible section toggles */
  includePhotoSection?: boolean;
  includeArnettSection?: boolean;
  /** Granular export options (overrides legacy flags when provided) */
  options?: Partial<CephReportExportOptions>;
  /** Saved patient visits / scenarios for multi-scenario comparison */
  scenarios?: CephScenarioExportEntry[];
  /** Optional embedded app logo (data URL) so offline HTML & PDF reports show the same favicon brand mark */
  logoDataUrl?: string | null;
}

interface ReportTabSection {
  id: string;
  label: string;
  html: string;
}

function buildReportSectionsAndMarkup(params: BuildReportParams): {
  headerMetaHtml: string;
  tabs: ReportTabSection[];
  notesHtml: string;
  generatedDate: string;
} {
  const { state, meta, scenarios = [] } = params;
  const opts: CephReportExportOptions = {
    ...DEFAULT_CEPH_REPORT_EXPORT_OPTIONS,
    ...(params.includePhotoSection === false ? { includePhotographic: false } : {}),
    ...(params.includeArnettSection === false ? { includeArnettTvl: false } : {}),
    ...(params.options || {}),
  };

  const plates: CephReportVisualPlates = {
    tracedCephDataUrl: params.visualPlates?.tracedCephDataUrl ?? params.tracedImageDataUrl ?? null,
    simBeforeDataUrl: params.visualPlates?.simBeforeDataUrl ?? null,
    simAfterDataUrl: params.visualPlates?.simAfterDataUrl ?? null,
    vtoSuperimpositionDataUrl: params.visualPlates?.vtoSuperimpositionDataUrl ?? null,
    scenarioSimPlates: params.visualPlates?.scenarioSimPlates,
  };

  const ceph = computeCephMeasurements(state.landmarks, state.calibrationMm);
  const photo = computePhotoMeasurements(
    state.landmarks,
    state.photoLandmarks,
    state.calibrationMm,
    {
      photoCalibrationMm: state.photoCalibrationMm,
      photoTransform: state.photoTransform,
    }
  );
  const vto = computeCephVto(
    state.landmarks,
    state.calibrationMm,
    state.vto,
    state.normPack
  );
  const summaryLines = generateClinicalSummary(
    ceph.values,
    photo.values,
    state.normPack,
    ceph.calibrated
  );
  const pack = NORM_PACKS[state.normPack];
  const generatedDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const renderSectionTable = (
    title: string,
    rows: ReturnType<typeof evaluateMeasurement>[]
  ) => {
    const validRows = rows.filter((r) => r.value !== null || !r.param.infoOnly);
    if (validRows.length === 0) return '';
    return `
      <section class="sec">
        <h3>${escapeHtml(title)}</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:30%">Parameter</th>
                <th style="width:14%">Analysis</th>
                <th style="width:15%">Measured</th>
                <th style="width:16%">Norm</th>
                <th style="width:25%">Clinical Interpretation</th>
              </tr>
            </thead>
            <tbody>
              ${validRows
                .map((ev) => {
                  const statusClass =
                    ev.status === 'high'
                      ? 'v-high'
                      : ev.status === 'low'
                      ? 'v-low'
                      : ev.status === 'borderline_high' || ev.status === 'borderline_low'
                      ? 'v-borderline'
                      : ev.status === 'normal'
                      ? 'v-norm'
                      : 'v-na';
                  const statusTag =
                    ev.status === 'high'
                      ? 'HIGH · '
                      : ev.status === 'low'
                      ? 'LOW · '
                      : ev.status === 'normal'
                      ? 'NORMAL · '
                      : '';
                  return `
                    <tr>
                      <td><strong>${escapeHtml(ev.param.label)}</strong>${ev.adjusted ? ' <span class="norm-adj">ADJ</span>' : ''}</td>
                      <td class="muted">${escapeHtml(ev.param.source)}</td>
                      <td class="mono ${statusClass}">${escapeHtml(formatMeasured(ev.value, ev.param.unit))}</td>
                      <td class="mono muted">${escapeHtml(ev.normTxt)} ${escapeHtml(ev.param.unit)}</td>
                      <td class="${statusClass}">${escapeHtml(statusTag + ev.interpretation)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  };

  const tabs: ReportTabSection[] = [];

  // TAB 1: Overview & Visual Plates (Diagnostic Summary + Tracings + Before/After Simulation Blend + VTO Superimposition)
  const overviewParts: string[] = [];
  if (opts.includeSummary) {
    overviewParts.push(`
      <div class="summary-box">
        <h2>Diagnostic Summary (${escapeHtml(pack.label)})</h2>
        <ul>
          ${summaryLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
        </ul>
      </div>
    `);
  }

  if (opts.includeTracedCeph && isSafeDataImageUrl(plates.tracedCephDataUrl)) {
    overviewParts.push(`
      <figure class="ceph-figure">
        <div class="fig-badge">Traced Cephalogram &amp; Landmarks</div>
        <img src="${plates.tracedCephDataUrl}" alt="Traced Cephalogram" />
        <figcaption>
          Norm pack: ${escapeHtml(pack.label)} · Calibration: ${
            ceph.calibrated && state.calibrationMm
              ? `${state.calibrationMm} mm scale verified`
              : 'Uncalibrated (angular &amp; proportional values only)'
          }
        </figcaption>
      </figure>
    `);
  }

  if (opts.includeSimBeforeAfter) {
    const validScenarioPlates = (plates.scenarioSimPlates || []).filter(
      (p) =>
        isSafeDataImageUrl(p.simDataUrl) &&
        (opts.selectedScenarioIds === undefined ||
          opts.selectedScenarioIds.includes(p.scenarioId))
    );

    if (validScenarioPlates.length >= 2 || (validScenarioPlates.length === 1 && validScenarioPlates[0].kind !== 'baseline' && isSafeDataImageUrl(plates.simBeforeDataUrl))) {
      const hasBaselineCard = validScenarioPlates.some((p) => p.kind === 'baseline');
      const cards: Array<{
        id: string;
        badge: string;
        accent: boolean;
        dataUrl: string;
        caption: string;
      }> = [];

      if (!hasBaselineCard && isSafeDataImageUrl(plates.simBeforeDataUrl)) {
        cards.push({
          id: 'baseline-ref',
          badge: 'Before · Baseline (T1)',
          accent: false,
          dataUrl: plates.simBeforeDataUrl,
          caption: 'Initial pre-treatment facial profile reference',
        });
      }

      for (const sp of validScenarioPlates) {
        const isBase = sp.kind === 'baseline';
        const metaPrefix = [
          isBase ? 'Baseline' : sp.kind === 'visit' ? 'Visit' : 'Plan',
          sp.visitDate,
        ]
          .filter(Boolean)
          .join(' · ');
        const moveText =
          sp.movements.length > 0
            ? sp.movements.join(' · ')
            : isBase
            ? 'Initial pre-treatment profile'
            : 'No VTO movement delta';
        cards.push({
          id: sp.scenarioId,
          badge: isBase ? `Before · ${sp.name}` : sp.name,
          accent: !isBase,
          dataUrl: sp.simDataUrl,
          caption: metaPrefix ? `${metaPrefix} — ${moveText}` : moveText,
        });
      }

      overviewParts.push(`
        <section class="sec">
          <h3>Facial &amp; Profile Simulation Blend — Selected Scenarios (${cards.length})</h3>
          <div class="compare-grid">
            ${cards
              .map(
                (card) => `
              <figure class="ceph-figure compare-card" data-scenario-sim-id="${escapeHtml(card.id)}">
                <div class="fig-badge${card.accent ? ' fig-badge-accent' : ''}">${escapeHtml(card.badge)}</div>
                <img src="${card.dataUrl}" alt="${escapeHtml(card.badge)} Simulation" />
                <figcaption>${escapeHtml(card.caption)}</figcaption>
              </figure>
            `
              )
              .join('')}
          </div>
        </section>
      `);
    } else if (
      isSafeDataImageUrl(plates.simBeforeDataUrl) &&
      isSafeDataImageUrl(plates.simAfterDataUrl)
    ) {
      const mv = describeVtoMovements(state.vto);
      overviewParts.push(`
        <section class="sec">
          <h3>Facial &amp; Profile Simulation Blend (Before T1 vs Predicted T2)</h3>
          <div class="compare-grid">
            <figure class="ceph-figure compare-card">
              <div class="fig-badge">Before · Baseline (T1)</div>
              <img src="${plates.simBeforeDataUrl}" alt="Before Baseline Simulation" />
              <figcaption>Initial pre-treatment profile &amp; skeletal contour</figcaption>
            </figure>
            <figure class="ceph-figure compare-card">
              <div class="fig-badge fig-badge-accent">After · Predicted VTO (T2)</div>
              <img src="${plates.simAfterDataUrl}" alt="After Predicted VTO Simulation" />
              <figcaption>${
                mv.length > 0
                  ? escapeHtml(mv.join(' · '))
                  : 'Predicted soft-tissue &amp; skeletal outcome'
              }</figcaption>
            </figure>
          </div>
        </section>
      `);
    }
  }

  if (opts.includeVtoSuperimposition && isSafeDataImageUrl(plates.vtoSuperimpositionDataUrl)) {
    overviewParts.push(`
      <figure class="ceph-figure">
        <div class="fig-badge fig-badge-accent">VTO Skeletal &amp; Dental Overlay (T1 vs T2)</div>
        <img src="${plates.vtoSuperimpositionDataUrl}" alt="VTO Skeletal &amp; Dental Overlay" />
        <figcaption>Cranial-base registered T1 dashed vs T2 predicted skeletal &amp; dental positions over lateral cephalogram</figcaption>
      </figure>
    `);
  }

  if (overviewParts.length > 0) {
    tabs.push({
      id: 'overview',
      label: 'Overview & Visuals',
      html: overviewParts.join(''),
    });
  }

  // TAB 2: Composite Cephalometrics
  if (opts.includeCompositeCeph) {
    const cephHtml = CEPH_SECTIONS.filter((sec) => sec.id !== 'arnett_tvl')
      .map((sec) => {
        const evaluated = sec.rows.map((p) =>
          evaluateMeasurement(p, ceph.values[p.key], state.normPack, ceph.calibrated)
        );
        return renderSectionTable(sec.title, evaluated);
      })
      .join('');
    if (cephHtml.trim()) {
      tabs.push({
        id: 'ceph',
        label: 'Cephalometrics',
        html: cephHtml,
      });
    }
  }

  // TAB 3: Arnett TVL
  if (opts.includeArnettTvl) {
    const arnettSec = CEPH_SECTIONS.find((sec) => sec.id === 'arnett_tvl');
    if (arnettSec) {
      const evaluated = arnettSec.rows.map((p) =>
        evaluateMeasurement(p, ceph.values[p.key], state.normPack, ceph.calibrated)
      );
      const html = renderSectionTable(arnettSec.title, evaluated);
      if (html.trim()) {
        tabs.push({
          id: 'arnett',
          label: 'Arnett TVL',
          html,
        });
      }
    }
  }

  // TAB 4: Photographic Analysis
  if (opts.includePhotographic) {
    const photoEvaluated = PHOTO_SECTION.rows.map((p) =>
      evaluateMeasurement(p, photo.values[p.key], state.normPack, photo.calibrated)
    );
    const hasAnyPhotoValue = photoEvaluated.some((ev) => ev.value !== null);
    if (hasAnyPhotoValue) {
      tabs.push({
        id: 'photo',
        label: 'Photographic',
        html: renderSectionTable(PHOTO_SECTION.title, photoEvaluated),
      });
    }
  }

  // TAB 5: Active VTO Metrics + Selected Saved Scenarios Comparison
  if (opts.includeVtoMetrics) {
    const vtoParts: string[] = [];
    const vtoMovements = describeVtoMovements(state.vto);
    if (Math.abs(vto.coupledLeFortAutorotDeg) >= 0.1) {
      vtoMovements.push(
        `Coupled Mand Autorot ${vto.coupledLeFortAutorotDeg > 0 ? '+' : '−'}${Math.abs(
          vto.coupledLeFortAutorotDeg
        ).toFixed(1)}° ${vto.coupledLeFortAutorotDeg < 0 ? 'CCW' : 'CW'}`
      );
    }
    if (vto.active) {
      vtoParts.push(`
        <section class="sec">
          <h3>Active Visual Treatment Objective (VTO · T1 &rarr; T2)</h3>
          <div class="muted" style="font-size:12px;margin-bottom:4px;">Planned movements: ${escapeHtml(
            vtoMovements.join(' · ')
          )}</div>
          <div class="muted" style="font-size:11px;margin-bottom:8px;">&Delta; Change key: <span class="d-improved">green = toward norm</span> · <span class="d-neutral">slate = within norm / unchanged</span> · <span class="d-worsened">amber = away from norm</span></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:40%">Parameter</th>
                  <th style="width:20%">T1 Baseline</th>
                  <th style="width:20%">VTO Predicted T2</th>
                  <th style="width:20%">&Delta; Change</th>
                </tr>
              </thead>
              <tbody>
                ${vto.comparisonRows
                  .map((row) => {
                    const dTxt =
                      row.delta === null
                        ? '—'
                        : `${row.delta > 0 ? '+' : ''}${row.delta.toFixed(1)} ${row.unit}`;
                    const dCls =
                      row.delta === null || Math.abs(row.delta) < 0.05
                        ? 'd-neutral'
                        : row.trajectory === 'improved'
                        ? 'd-improved'
                        : row.trajectory === 'worsened'
                        ? 'd-worsened'
                        : 'd-neutral';
                    return `
                      <tr>
                        <td><strong>${escapeHtml(row.label)}</strong></td>
                        <td class="mono muted">${escapeHtml(formatMeasured(row.t1, row.unit))}</td>
                        <td class="mono"><strong>${escapeHtml(formatMeasured(row.t2, row.unit))}</strong></td>
                        <td class="mono ${dCls}">${escapeHtml(dTxt)}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `);
    }

    // Selected Multi-Scenario Comparison (respects explicit empty selection)
    const chosenScenarios = resolveChosenExportScenarios(
      scenarios,
      opts.selectedScenarioIds
    );

    if (chosenScenarios.length > 0) {
      const scenarioRowsHtml = chosenScenarios
        .map((sc) => {
          const lm = sc.landmarks && Object.keys(sc.landmarks).length > 0 ? sc.landmarks : state.landmarks;
          const cal = sc.calibrationMm !== undefined ? sc.calibrationMm : state.calibrationMm;
          const scVto = computeCephVto(lm, cal, sc.vtoPlan, state.normPack);
          const mv = describeVtoMovements(sc.vtoPlan);
          const vals = scVto.active ? scVto.t2Values : scVto.t1Values;
          const kindLbl =
            sc.kind === 'baseline' ? 'Baseline' : sc.kind === 'visit' ? 'Visit' : 'Plan';
          return `
            <tr>
              <td>
                <strong>${escapeHtml(sc.name)}</strong>
                <div class="muted" style="font-size:11px;">${escapeHtml(kindLbl)}${
                  sc.visitDate ? ` · ${escapeHtml(sc.visitDate)}` : ''
                }${sc.note ? ` · ${escapeHtml(sc.note)}` : ''}</div>
              </td>
              <td style="font-size:11.5px;">${
                mv.length > 0 ? escapeHtml(mv.join(' · ')) : '<span class="muted">Baseline / No VTO shift</span>'
              }</td>
              <td class="mono">${escapeHtml(formatMeasured(vals.ANB, '°'))}</td>
              <td class="mono">${escapeHtml(formatMeasured(vals.FMA, '°'))}</td>
              <td class="mono">${escapeHtml(formatMeasured(vals.U1SN, '°'))}</td>
              <td class="mono">${escapeHtml(formatMeasured(vals.IMPA, '°'))}</td>
              <td class="mono">${escapeHtml(formatMeasured(vals.Overjet, 'mm'))}</td>
              <td class="mono">${escapeHtml(formatMeasured(vals.ULE, 'mm'))}</td>
            </tr>
          `;
        })
        .join('');

      vtoParts.push(`
        <section class="sec">
          <h3>Saved Visits &amp; Treatment Scenarios Comparison (${chosenScenarios.length})</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:22%">Visit / Scenario</th>
                  <th style="width:28%">Planned VTO / Growth</th>
                  <th>ANB</th>
                  <th>FMA</th>
                  <th>U1-SN</th>
                  <th>IMPA</th>
                  <th>OJ</th>
                  <th>UL-E</th>
                </tr>
              </thead>
              <tbody>
                ${scenarioRowsHtml}
              </tbody>
            </table>
          </div>
        </section>
      `);
    }

    if (vtoParts.length > 0) {
      tabs.push({
        id: 'vto',
        label: chosenScenarios.length > 1 ? `VTO & Scenarios (${chosenScenarios.length})` : 'VTO & Growth',
        html: vtoParts.join(''),
      });
    }
  }

  const notesHtml =
    opts.includeClinicianNotes && state.caseNotes.trim()
      ? `<div class="notes-box"><strong>Clinician Notes:</strong>\n${escapeHtml(state.caseNotes.trim())}</div>`
      : '';

  const headerMetaHtml = `
    <div class="meta-grid">
      <div><span class="meta-label">Patient</span><span class="meta-val">${escapeHtml(meta.patientName || 'Clinical Case')}</span></div>
      <div><span class="meta-label">Age / Sex</span><span class="meta-val">${escapeHtml([meta.age, meta.sex].filter(Boolean).join(' · ') || '—')}</span></div>
      <div><span class="meta-label">Record ID</span><span class="meta-val">${escapeHtml(meta.recordId || '—')}</span></div>
      <div><span class="meta-label">Report Date</span><span class="meta-val">${escapeHtml(generatedDate)}</span></div>
    </div>
  `;

  return { headerMetaHtml, tabs, notesHtml, generatedDate };
}

/**
 * Generates the printable inner HTML sheet (all selected sections expanded, zero tab UI)
 * for clean in-DOM window.print() PDF export across Desktop, Tablet, and Mobile browsers.
 */
export function buildPrintableReportBodyHtml(params: BuildReportParams): string {
  const { headerMetaHtml, tabs, notesHtml } = buildReportSectionsAndMarkup(params);
  const allSectionsHtml = tabs
    .map(
      (t) => `
      <div class="print-section-block" data-report-section="${escapeHtml(t.id)}">
        ${t.html}
      </div>
    `
    )
    .join('');

  const safeLogoSrc = isSafeDataImageUrl(params.logoDataUrl)
    ? params.logoDataUrl
    : '/favicon.ico';

  return `
    <article class="inkd-print-article">
      <header class="rep-head">
        <div class="brand-lockup">
          <img src="${safeLogoSrc}" alt="inKD Logo" class="brand-logo" />
          <div>
            <h1 class="brand-title">inKD Cephalometric &amp; Photographic Report</h1>
            <div class="brand-sub">Dr. Kartik Dholakia · Clinical Orthodontics Diagnostic Suite</div>
          </div>
        </div>
      </header>
      ${headerMetaHtml}
      ${allSectionsHtml}
      ${notesHtml}
      <footer>
        <span>Generated by inKD Chairside &amp; Cephalometric Studio</span>
        <span>For clinical decision support — verify landmark placement &amp; calibration before surgical planning.</span>
      </footer>
    </article>
  `;
}

/**
 * Generates a complete, self-contained, offline-ready, mobile/tablet/laptop responsive
 * section-tabbed standalone HTML clinical report (auto-expands all selected sections on Print/PDF).
 */
export function buildStandaloneHtmlReport(params: BuildReportParams): string {
  const { meta } = params;
  const { headerMetaHtml, tabs, notesHtml } = buildReportSectionsAndMarkup(params);
  const defaultTabId = tabs[0]?.id || 'all';

  const tabBarHtml =
    tabs.length > 1
      ? `
      <nav class="tab-bar" role="tablist" aria-label="Clinical Report Sections">
        ${tabs
          .map(
            (t, idx) => `
          <button
            type="button"
            role="tab"
            class="tab-btn${idx === 0 ? ' is-active' : ''}"
            data-tab-target="${escapeHtml(t.id)}"
            aria-selected="${idx === 0 ? 'true' : 'false'}"
          >${escapeHtml(t.label)}</button>
        `
          )
          .join('')}
        <button
          type="button"
          role="tab"
          class="tab-btn tab-btn-all"
          data-tab-target="all"
          aria-selected="false"
        >All Sections</button>
      </nav>
    `
      : '';

  const tabPanelsHtml = tabs
    .map(
      (t, idx) => `
      <div
        class="tab-panel${idx === 0 ? ' is-active' : ''}"
        role="tabpanel"
        data-tab-panel="${escapeHtml(t.id)}"
      >
        ${t.html}
      </div>
    `
    )
    .join('');

  const safeStandaloneLogo = isSafeDataImageUrl(params.logoDataUrl)
    ? params.logoDataUrl
    : null;
  const faviconTag = safeStandaloneLogo
    ? `<link rel="icon" type="image/png" href="${safeStandaloneLogo}" />\n`
    : `<link rel="icon" type="image/png" href="/favicon.ico" />\n`;
  const headerLogoHtml = safeStandaloneLogo
    ? `<img src="${safeStandaloneLogo}" alt="inKD Logo" class="brand-logo" />`
    : `<img src="/favicon.ico" alt="inKD Logo" class="brand-logo" onerror="this.style.display='none'" />`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${faviconTag}<title>inKD Cephalometric Report — ${escapeHtml(meta.patientName || 'Clinical Case')}</title>
<style>
  :root {
    --ink: #0f172a;
    --muted: #475569;
    --line: #cbd5e1;
    --surface: #f8fafc;
    --accent: #0284c7;
    --high: #b91c1c;
    --low: #1d4ed8;
    --norm: #15803d;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px 14px 48px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Plus Jakarta Sans", Helvetica, Arial, sans-serif;
    color: var(--ink);
    background: #eef2f6;
    line-height: 1.48;
  }
  .sheet {
    max-width: 980px;
    margin: 0 auto;
    background: #ffffff;
    border: 1px solid #dbe2ea;
    border-radius: 14px;
    padding: 24px 28px;
    box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
  }
  .rep-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 14px;
    margin-bottom: 16px;
  }
  .brand-lockup {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .brand-logo {
    width: 38px;
    height: 38px;
    border-radius: 9px;
    object-fit: cover;
    flex-shrink: 0;
    border: 1px solid rgba(15, 23, 42, 0.14);
  }
  .brand-title {
    margin: 0;
    font-size: 20px;
    letter-spacing: -0.02em;
  }
  .brand-sub {
    font-size: 12px;
    color: var(--muted);
    margin-top: 2px;
  }
  .print-btn {
    border: 1px solid #0284c7;
    background: #0284c7;
    color: #fff;
    padding: 9px 14px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .print-btn:hover { background: #0369a1; }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px 16px;
    padding: 12px 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    margin-bottom: 16px;
    font-size: 13px;
  }
  .meta-label {
    font-size: 11px;
    color: var(--muted);
    display: block;
  }
  .meta-val { font-weight: 600; }
  .tab-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    padding: 6px;
    margin-bottom: 18px;
    background: #f1f5f9;
    border: 1px solid #dbe2ea;
    border-radius: 11px;
    position: sticky;
    top: 8px;
    z-index: 10;
  }
  .tab-btn {
    appearance: none;
    border: 1px solid transparent;
    background: transparent;
    color: #334155;
    padding: 8px 13px;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, color 140ms ease;
  }
  .tab-btn:hover {
    background: rgba(2, 132, 199, 0.08);
    color: #0f172a;
  }
  .tab-btn.is-active {
    background: #0284c7;
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(2, 132, 199, 0.25);
  }
  .tab-btn-all {
    margin-left: auto;
    border-color: #cbd5e1;
  }
  .tab-panel { display: none; }
  .tab-panel.is-active { display: block; }
  .summary-box {
    background: #f0f9ff;
    border: 1px solid #bae6fd;
    border-radius: 10px;
    padding: 14px 16px;
    margin-bottom: 18px;
  }
  .summary-box h2 {
    margin: 0 0 8px;
    font-size: 14px;
    color: #0c4a6e;
  }
  .summary-box ul {
    margin: 0;
    padding-left: 18px;
    font-size: 13.5px;
  }
  .summary-box li { margin-bottom: 4px; }
  .compare-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .ceph-figure {
    margin: 0 0 18px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: #060a12;
    text-align: center;
  }
  .compare-card { margin-bottom: 0; }
  .fig-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: #e2e8f0;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.35);
    padding: 3px 9px;
    border-radius: 6px;
    margin-bottom: 8px;
  }
  .fig-badge-accent {
    color: #38bdf8;
    border-color: rgba(56, 189, 248, 0.5);
  }
  .ceph-figure img {
    max-width: 100%;
    height: auto;
    border-radius: 6px;
    display: block;
    margin: 0 auto;
  }
  .ceph-figure figcaption {
    margin-top: 8px;
    font-size: 11.5px;
    color: #cbd5e1;
  }
  .sec { margin-top: 18px; }
  .sec:first-child { margin-top: 0; }
  .sec h3 {
    margin: 0 0 8px;
    font-size: 15px;
    color: #0f172a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 4px;
  }
  .table-wrap {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    border-radius: 8px;
  }
  table {
    width: 100%;
    min-width: 540px;
    border-collapse: collapse;
    font-size: 12.5px;
  }
  th, td {
    border: 1px solid #dce3ec;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f1f5f9;
    font-weight: 600;
    color: #334155;
  }
  .mono {
    font-family: ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  .muted { color: var(--muted); }
  .v-high { color: var(--high); font-weight: 600; }
  .v-low { color: var(--low); font-weight: 600; }
  .v-borderline { color: #b45309; font-weight: 600; }
  .v-norm { color: var(--norm); font-weight: 600; }
  .v-na { color: #94a3b8; }
  .d-improved { color: #15803d; font-weight: 600; }
  .d-neutral { color: #475569; font-weight: 500; }
  .d-worsened { color: #b45309; font-weight: 600; }
  .norm-adj {
    display: inline-block;
    font-size: 10px;
    font-weight: 700;
    color: #0369a1;
    background: #e0f2fe;
    padding: 1px 4px;
    border-radius: 4px;
    margin-left: 4px;
  }
  .notes-box {
    margin-top: 20px;
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--surface);
    font-size: 13px;
    white-space: pre-wrap;
  }
  footer {
    margin-top: 24px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
    font-size: 11.5px;
    color: var(--muted);
    display: flex;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  @media (max-width: 768px) {
    body { padding: 10px 8px 36px; }
    .sheet { padding: 14px 14px; border-radius: 10px; }
    .brand-title { font-size: 17px; }
    .meta-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .compare-grid { grid-template-columns: 1fr; }
    table { font-size: 11.5px; }
  }
  @media print {
    @page { size: A4; margin: 11mm; }
    body { background: #ffffff; padding: 0; }
    .sheet { box-shadow: none; border: none; padding: 0; max-width: none; }
    .print-btn, .tab-bar { display: none !important; }
    .tab-panel { display: block !important; margin-bottom: 14px; }
    .table-wrap { overflow: visible !important; }
    table { min-width: 0 !important; }
    .compare-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .ceph-figure, .summary-box, tr { break-inside: avoid; page-break-inside: avoid; }
    h3 { break-after: avoid; page-break-after: avoid; }
  }
</style>
</head>
<body>
  <article class="sheet">
    <header class="rep-head">
      <div class="brand-lockup">
        ${headerLogoHtml}
        <div>
          <h1 class="brand-title">inKD Cephalometric &amp; Photographic Report</h1>
          <div class="brand-sub">Dr. Kartik Dholakia · Clinical Orthodontics Diagnostic Suite</div>
        </div>
      </div>
      <button type="button" class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </header>

    ${headerMetaHtml}
    ${tabBarHtml}
    <div id="inkd-tab-panels">
      ${tabPanelsHtml}
    </div>
    ${notesHtml}

    <footer>
      <span>Generated by inKD Chairside &amp; Cephalometric Studio</span>
      <span>For clinical decision support — verify landmark placement &amp; calibration before surgical planning.</span>
    </footer>
  </article>
  <script>
    (function () {
      var buttons = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
      var panels = Array.prototype.slice.call(document.querySelectorAll('.tab-panel'));
      if (!buttons.length || !panels.length) return;
      function activate(target) {
        buttons.forEach(function (btn) {
          var isMatch = btn.getAttribute('data-tab-target') === target;
          btn.classList.toggle('is-active', isMatch);
          btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
        });
        panels.forEach(function (panel) {
          var show = target === 'all' || panel.getAttribute('data-tab-panel') === target;
          panel.classList.toggle('is-active', show);
        });
      }
      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          activate(btn.getAttribute('data-tab-target') || '${escapeHtml(defaultTabId)}');
        });
      });
    })();
  </script>
</body>
</html>`;
}

export interface PortableCephJsonPackage {
  format: 'inkd-ceph-v1';
  exportedAt: string;
  meta: CephPatientMeta;
  state: CephWorkspaceState;
}

export function serializeCephCaseJson(
  state: CephWorkspaceState,
  meta: CephPatientMeta
): string {
  const pkg: PortableCephJsonPackage = {
    format: 'inkd-ceph-v1',
    exportedAt: new Date().toISOString(),
    meta,
    state,
  };
  return JSON.stringify(pkg, null, 2);
}

export function parseCephCaseJson(raw: string): {
  state: CephWorkspaceState;
  meta?: Partial<CephPatientMeta>;
} | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const candidate = (parsed.state ?? parsed) as Record<string, unknown>;
    if (!candidate || typeof candidate !== 'object') return null;

    const sanitizePts = (obj: unknown): Record<string, { x: number; y: number }> => {
      if (!obj || typeof obj !== 'object') return {};
      const out: Record<string, { x: number; y: number }> = {};
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (
          v &&
          typeof v === 'object' &&
          typeof (v as { x?: unknown }).x === 'number' &&
          typeof (v as { y?: unknown }).y === 'number'
        ) {
          out[k] = {
            x: (v as { x: number }).x,
            y: (v as { y: number }).y,
          };
        }
      }
      return out;
    };

    const rawPack = candidate.normPack as NormPackId | undefined;
    const normPack: NormPackId =
      rawPack && rawPack in NORM_PACKS ? rawPack : 'default';

    const state: CephWorkspaceState = {
      landmarks: sanitizePts(candidate.landmarks ?? candidate.points),
      photoLandmarks: sanitizePts(candidate.photoLandmarks),
      calibrationMm:
        typeof candidate.calibrationMm === 'number' && candidate.calibrationMm > 0
          ? candidate.calibrationMm
          : null,
      photoCalibrationMm:
        typeof candidate.photoCalibrationMm === 'number' && candidate.photoCalibrationMm > 0
          ? candidate.photoCalibrationMm
          : null,
      normPack,
      depthMode: candidate.depthMode === 'deep' ? 'deep' : 'quick',
      viewMode:
        candidate.viewMode === 'blend' || candidate.viewMode === 'photo'
          ? candidate.viewMode
          : 'ceph',
      photoTransform: {
        ...DEFAULT_PHOTO_TRANSFORM,
        ...(typeof candidate.photoTransform === 'object' && candidate.photoTransform
          ? (candidate.photoTransform as Partial<typeof DEFAULT_PHOTO_TRANSFORM>)
          : {}),
        flipX: Boolean(
          typeof candidate.photoTransform === 'object' &&
            candidate.photoTransform &&
            (candidate.photoTransform as { flipX?: unknown }).flipX
        ),
      },
      traceLayers: {
        ...DEFAULT_TRACE_LAYERS,
        ...(typeof candidate.traceLayers === 'object' && candidate.traceLayers
          ? (candidate.traceLayers as Partial<typeof DEFAULT_TRACE_LAYERS>)
          : {}),
      },
      radiographFilter:
        candidate.radiographFilter === 'radiograph_crisp' ||
        candidate.radiographFilter === 'inverted_xray'
          ? candidate.radiographFilter
          : 'original',
      tracingOnly: Boolean(candidate.tracingOnly),
      labelMode:
        candidate.labelMode === 'full' || candidate.labelMode === 'none'
          ? candidate.labelMode
          : 'abbr',
      caseNotes: typeof candidate.caseNotes === 'string' ? candidate.caseNotes : '',
      vto: {
        ...DEFAULT_CEPH_VTO_PLAN,
        ...(typeof candidate.vto === 'object' && candidate.vto
          ? (candidate.vto as Partial<CephVtoPlanData>)
          : {}),
      },
    };

    const meta =
      parsed.meta && typeof parsed.meta === 'object'
        ? (parsed.meta as Partial<CephPatientMeta>)
        : undefined;

    return { state, meta };
  } catch {
    return null;
  }
}
