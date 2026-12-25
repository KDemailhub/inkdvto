import { Point2D } from './orthoMath';

export type CephLandmarkGroup = 'calib' | 'skeletal' | 'dental' | 'soft' | 'photo';

export interface CephLandmarkDef {
  id: string;
  abbr: string;
  name: string;
  group: CephLandmarkGroup;
  /** Included in the swift Quick Chairside screening set */
  core?: boolean;
  /** Primary anatomical anchor recommended for Photo-to-Ceph superimposition */
  alignAnchor?: boolean;
  /** Used specifically for Photographic facial analysis (PH_OWN) */
  photoOnly?: boolean;
  /** Shared between lateral cephalogram and lateral profile photograph */
  sharedWithPhoto?: boolean;
  /** Concise summary of analyses/metrics unlocked by this landmark */
  unlocks: string;
  definition: string;
}

export const CEPH_LANDMARKS: ReadonlyArray<CephLandmarkDef> = [
  // Calibration (2)
  {
    id: 'Cal1',
    abbr: 'Cal1',
    name: 'Calibration point 1',
    group: 'calib',
    core: true,
    unlocks: 'All mm measurements',
    definition: 'First end of a known reference distance (ruler graticule or marker).',
  },
  {
    id: 'Cal2',
    abbr: 'Cal2',
    name: 'Calibration point 2',
    group: 'calib',
    core: true,
    unlocks: 'All mm measurements',
    definition: 'Second end of the same known reference distance.',
  },

  // Skeletal (16)
  {
    id: 'S',
    abbr: 'S',
    name: 'Sella',
    group: 'skeletal',
    core: true,
    unlocks: 'SNA · SNB · SN–GoGn · Jarabak',
    definition: 'Geometric centre of the pituitary fossa (sella turcica).',
  },
  {
    id: 'N',
    abbr: 'N',
    name: 'Nasion',
    group: 'skeletal',
    core: true,
    unlocks: 'SNA · SNB · ANB · N-Perp',
    definition: 'Most anterior point of the frontonasal suture in the midsagittal plane.',
  },
  {
    id: 'Po',
    abbr: 'Po',
    name: 'Porion',
    group: 'skeletal',
    core: true,
    unlocks: 'FH Plane · FMA · TVL',
    definition: 'Most superior point of the external auditory meatus (anatomic porion).',
  },
  {
    id: 'Or',
    abbr: 'Or',
    name: 'Orbitale',
    group: 'skeletal',
    core: true,
    unlocks: 'FH Plane · FMA · McNamara',
    definition: 'Most inferior point on the inferior margin of the bony orbit.',
  },
  {
    id: 'A',
    abbr: 'A',
    name: 'Point A (Subspinale)',
    group: 'skeletal',
    core: true,
    unlocks: 'SNA · ANB · Wits · U1–NA',
    definition: 'Deepest midline concavity of the maxillary alveolar process between ANS and prosthion.',
  },
  {
    id: 'B',
    abbr: 'B',
    name: 'Point B (Supramentale)',
    group: 'skeletal',
    core: true,
    unlocks: 'SNB · ANB · Wits · L1–NB',
    definition: 'Deepest midline concavity of the mandibular symphysis between infradentale and pogonion.',
  },
  {
    id: 'Pog',
    abbr: 'Pog',
    name: 'Pogonion',
    group: 'skeletal',
    core: true,
    unlocks: 'Facial Angle · Pog–NB · Downs',
    definition: 'Most anterior point of the bony chin in the midsagittal plane.',
  },
  {
    id: 'Gn',
    abbr: 'Gn',
    name: 'Gnathion',
    group: 'skeletal',
    core: true,
    unlocks: 'SN–GoGn · Y-Axis · Co–Gn',
    definition: 'Most anteroinferior point on the symphysis, midway between pogonion and menton.',
  },
  {
    id: 'Me',
    abbr: 'Me',
    name: 'Menton',
    group: 'skeletal',
    core: true,
    unlocks: 'FMA · IMPA · Jarabak · TAFH',
    definition: 'Most inferior point of the mandibular symphysis.',
  },
  {
    id: 'Go',
    abbr: 'Go',
    name: 'Gonion',
    group: 'skeletal',
    core: true,
    unlocks: 'FMA · IMPA · SN–GoGn · Jarabak',
    definition: 'Most posteroinferior point at the angle of the mandible.',
  },
  {
    id: 'ANS',
    abbr: 'ANS',
    name: 'Anterior Nasal Spine',
    group: 'skeletal',
    unlocks: 'Deep · Palatal Plane · LAFH%',
    definition: 'Tip of the anterior nasal spine, anterior limit of the palatal plane.',
  },
  {
    id: 'PNS',
    abbr: 'PNS',
    name: 'Posterior Nasal Spine',
    group: 'skeletal',
    unlocks: 'Deep · Palatal Plane · U1–PP',
    definition: 'Most posterior point of the hard palate, posterior limit of the palatal plane.',
  },
  {
    id: 'Ar',
    abbr: 'Ar',
    name: 'Articulare',
    group: 'skeletal',
    unlocks: 'Deep · Björk Sum · Gonial',
    definition: 'Intersection of the posterior border of the ramus with the inferior cranial base.',
  },
  {
    id: 'Ba',
    abbr: 'Ba',
    name: 'Basion',
    group: 'skeletal',
    unlocks: 'Deep · Cranial Base N–S–Ba',
    definition: 'Most inferior-posterior point on the anterior margin of the foramen magnum.',
  },
  {
    id: 'Co',
    abbr: 'Co',
    name: 'Condylion',
    group: 'skeletal',
    unlocks: 'Deep · McNamara Co–A/Co–Gn · VTO Hinge',
    definition: 'Most superior-posterior point on the mandibular condyle (McNamara Co-A / Co-Gn).',
  },
  {
    id: 'Aalv',
    abbr: 'Aalv',
    name: 'Labial Alveolus (Holdaway)',
    group: 'skeletal',
    unlocks: 'Deep · Holdaway Lip Thickness',
    definition: 'Labial surface of the maxillary alveolus ~3 mm below Point A (Holdaway basic lip thickness).',
  },

  // Dental (7)
  {
    id: 'U1i',
    abbr: 'U1i',
    name: 'Upper Incisor Edge',
    group: 'dental',
    core: true,
    unlocks: 'U1–SN · Interincisal · Overjet · VTO',
    definition: 'Incisal tip of the most prominent maxillary central incisor.',
  },
  {
    id: 'U1a',
    abbr: 'U1a',
    name: 'Upper Incisor Apex',
    group: 'dental',
    core: true,
    unlocks: 'U1–SN · U1–NA · Interincisal',
    definition: 'Root apex of the maxillary central incisor.',
  },
  {
    id: 'L1i',
    abbr: 'L1i',
    name: 'Lower Incisor Edge',
    group: 'dental',
    core: true,
    unlocks: 'IMPA · Interincisal · Overjet · VTO',
    definition: 'Incisal tip of the most prominent mandibular central incisor.',
  },
  {
    id: 'L1a',
    abbr: 'L1a',
    name: 'Lower Incisor Apex',
    group: 'dental',
    core: true,
    unlocks: 'IMPA · L1–NB · Interincisal',
    definition: 'Root apex of the mandibular central incisor.',
  },
  {
    id: 'OcA',
    abbr: 'OcA',
    name: 'Occlusal Plane Anterior',
    group: 'dental',
    core: true,
    unlocks: 'Wits · OP–SN · Overjet/Overbite',
    definition: 'Midpoint of incisal overlap (anterior functional occlusal plane reference for Wits).',
  },
  {
    id: 'OcP',
    abbr: 'OcP',
    name: 'Occlusal Plane Posterior',
    group: 'dental',
    core: true,
    unlocks: 'Wits · OP–SN · OP–FH',
    definition: 'Midpoint of distal-most molar cuspal overlap (posterior occlusal plane reference).',
  },
  {
    id: 'U1L',
    abbr: 'U1L',
    name: 'U1 Labial Crown Surface',
    group: 'dental',
    unlocks: 'Deep · Holdaway Lip Strain',
    definition: 'Most labial surface of the maxillary central incisor crown (Holdaway lip strain).',
  },

  // Soft tissue — Ceph & Shared with Lateral Profile Photo (13)
  {
    id: 'G',
    abbr: 'G',
    name: 'Glabella (Soft Tissue)',
    group: 'soft',
    core: true,
    alignAnchor: true,
    sharedWithPhoto: true,
    unlocks: 'Photo Align · Soft Convexity · Thirds',
    definition: 'Most prominent soft-tissue point of the forehead in the midsagittal plane.',
  },
  {
    id: 'Pn',
    abbr: 'Pn',
    name: 'Pronasale',
    group: 'soft',
    core: true,
    alignAnchor: true,
    sharedWithPhoto: true,
    unlocks: 'Photo Align · Ricketts E-Line · Goode',
    definition: 'Most prominent point of the nasal tip (Ricketts E-Line & primary photo anchor).',
  },
  {
    id: 'Cm',
    abbr: 'Cm',
    name: 'Columella',
    group: 'soft',
    core: true,
    sharedWithPhoto: true,
    unlocks: 'Nasolabial Angle (Burstone)',
    definition: 'Most anterior-inferior point of the columella of the nose (nasolabial angle).',
  },
  {
    id: 'Sn',
    abbr: 'Sn',
    name: 'Subnasale',
    group: 'soft',
    core: true,
    alignAnchor: true,
    sharedWithPhoto: true,
    unlocks: 'Photo Align · Nasolabial · Arnett TVL',
    definition: 'Point where the columella meets the upper lip (Arnett TVL origin & photo anchor).',
  },
  {
    id: "A'",
    abbr: "A'",
    name: 'Soft Tissue A Point',
    group: 'soft',
    unlocks: 'Deep · Arnett TVL · Holdaway',
    definition: 'Deepest concavity of the upper lip between subnasale and labrale superius.',
  },
  {
    id: 'UL',
    abbr: 'UL',
    name: 'Labrale Superius (Upper Lip)',
    group: 'soft',
    core: true,
    sharedWithPhoto: true,
    unlocks: 'E-Line · Nasolabial · VTO Lip',
    definition: 'Most anterior point of the upper lip vermilion.',
  },
  {
    id: 'Sto',
    abbr: 'Sto',
    name: 'Stomion',
    group: 'soft',
    sharedWithPhoto: true,
    unlocks: 'Deep · Photo Lip Ratio · Profile Morph',
    definition: 'Point where the upper and lower lips meet at rest.',
  },
  {
    id: 'LL',
    abbr: 'LL',
    name: 'Labrale Inferius (Lower Lip)',
    group: 'soft',
    core: true,
    sharedWithPhoto: true,
    unlocks: 'E-Line · Labiomental · VTO Lip',
    definition: 'Most anterior point of the lower lip vermilion.',
  },
  {
    id: 'Si',
    abbr: 'Si',
    name: 'Mentolabial Sulcus (Submentale)',
    group: 'soft',
    sharedWithPhoto: true,
    unlocks: 'Deep · Labiomental · Arnett Soft B',
    definition: 'Deepest soft-tissue concavity between lower lip and chin (soft B-point).',
  },
  {
    id: "Pog'",
    abbr: "Pog'",
    name: 'Soft-Tissue Pogonion',
    group: 'soft',
    core: true,
    alignAnchor: true,
    sharedWithPhoto: true,
    unlocks: 'Photo Align · E-Line · VTO Chin',
    definition: 'Most anterior point of the soft-tissue chin (Ricketts E-Line & primary photo anchor).',
  },
  {
    id: "Me'",
    abbr: "Me'",
    name: 'Soft-Tissue Menton',
    group: 'soft',
    sharedWithPhoto: true,
    unlocks: 'Deep · Photo Lower Third · VTO',
    definition: 'Most inferior point of the soft-tissue chin.',
  },
  {
    id: 'C',
    abbr: 'C',
    name: 'Cervical Point',
    group: 'soft',
    sharedWithPhoto: true,
    unlocks: 'Deep · Mentocervical · Throat Length',
    definition: 'Innermost junction between the submental plane and anterior neck.',
  },
  {
    id: "OR'",
    abbr: "OR'",
    name: 'Soft Orbital Rim (Arnett)',
    group: 'soft',
    unlocks: 'Deep · Arnett Orbital Rim TVL',
    definition: 'Soft tissue over the osseous infraorbital rim directly below the pupil.',
  },

  // Photographic-specific landmarks (PH_OWN)
  {
    id: 'Tr',
    abbr: 'Tr',
    name: 'Trichion (Hairline)',
    group: 'photo',
    photoOnly: true,
    unlocks: 'Photo · Facial Thirds (Upper)',
    definition: 'Midline hairline at the top of the forehead (upper limit of facial thirds).',
  },
  {
    id: "N'",
    abbr: "N'",
    name: 'Soft Nasion',
    group: 'photo',
    photoOnly: true,
    unlocks: 'Photo · Goode Ratio · Nasofacial',
    definition: 'Deepest point of the soft-tissue nasal root (Goode ratio & nasofacial angle).',
  },
  {
    id: 'En',
    abbr: 'En',
    name: 'Endocanthion',
    group: 'photo',
    photoOnly: true,
    unlocks: 'Photo · Canthal Tilt',
    definition: 'Medial corner of the palpebral fissure (canthal tilt).',
  },
  {
    id: 'Ex',
    abbr: 'Ex',
    name: 'Exocanthion',
    group: 'photo',
    photoOnly: true,
    unlocks: 'Photo · Canthal Tilt',
    definition: 'Lateral corner of the palpebral fissure (canthal tilt).',
  },
  {
    id: 'Sa',
    abbr: 'Sa',
    name: 'Superaurale',
    group: 'photo',
    photoOnly: true,
    unlocks: 'Photo · Ear Length / Ratio',
    definition: 'Highest point on the free margin of the ear helix (ear length).',
  },
  {
    id: 'Sba',
    abbr: 'Sba',
    name: 'Subaurale',
    group: 'photo',
    photoOnly: true,
    unlocks: 'Photo · Ear Length / Ratio',
    definition: 'Lowest point on the free margin of the ear lobe (ear length).',
  },
];

export const LANDMARK_BY_ID: Record<string, CephLandmarkDef> = Object.fromEntries(
  CEPH_LANDMARKS.map((l) => [l.id, l])
);

export const LANDMARK_GROUP_COLORS: Record<CephLandmarkGroup, string> = {
  calib: '#a3e635',
  skeletal: '#fbbf24',
  dental: '#38bdf8',
  soft: '#f472b6',
  photo: '#c084fc',
};

export const LANDMARK_GROUP_LABELS: Record<CephLandmarkGroup, string> = {
  calib: 'Calibration',
  skeletal: 'Skeletal',
  dental: 'Dental',
  soft: 'Soft Tissue',
  photo: 'Photographic',
};

// =========================================================================
// NORMS & PARAMETER DEFINITIONS (Matching inKD CCA Master Suite v32/v38)
// =========================================================================

export type NormPackId = 'default' | 'adult_male' | 'adult_female' | 'indian' | 'asian';

export interface ParameterDef {
  key: string;
  label: string;
  unit: '°' | 'mm' | '%';
  normTxt: string;
  lo: number;
  hi: number;
  lowLabel: string;
  highLabel: string;
  source: string;
  requiresCalibration?: boolean;
  /** Highlighted in Quick Chairside Screening mode */
  quickCore?: boolean;
  /** Informational reference without abnormal flags */
  infoOnly?: boolean;
}

export interface AnalysisSectionDef {
  id: string;
  title: string;
  domain: 'ceph' | 'photo';
  rows: ParameterDef[];
}

const P = (
  label: string,
  key: string,
  unit: '°' | 'mm' | '%',
  normTxt: string,
  lo: number,
  hi: number,
  lowLabel: string,
  highLabel: string,
  source: string,
  opts?: { requiresCalibration?: boolean; quickCore?: boolean; infoOnly?: boolean }
): ParameterDef => ({
  key,
  label,
  unit,
  normTxt,
  lo,
  hi,
  lowLabel,
  highLabel,
  source,
  requiresCalibration: opts?.requiresCalibration ?? unit === 'mm',
  quickCore: opts?.quickCore ?? false,
  infoOnly: opts?.infoOnly ?? false,
});

export const CEPH_SECTIONS: ReadonlyArray<AnalysisSectionDef> = [
  {
    id: 'skeletal_sagittal',
    title: '1. Skeletal — Sagittal',
    domain: 'ceph',
    rows: [
      P('SNA', 'SNA', '°', '82 ± 2', 80, 84, 'Maxillary retrusion', 'Maxillary protrusion', 'Steiner', { quickCore: true }),
      P('SNB', 'SNB', '°', '80 ± 2', 78, 82, 'Mandibular retrusion', 'Mandibular prognathism', 'Steiner', { quickCore: true }),
      P('ANB', 'ANB', '°', '2 ± 2', 0, 4, 'Class III skeletal tendency', 'Class II skeletal tendency', 'Steiner', { quickCore: true }),
      P('Wits appraisal (AO–BO)', 'Wits', 'mm', 'M −1 ± 2 · F 0 ± 2', -2, 2, 'Class III skeletal tendency', 'Class II skeletal tendency', 'Jacobson'),
      P('A to N-perpendicular', 'AtoNperp', 'mm', '0 ± 2', -2, 2, 'Maxillary retrusion', 'Maxillary protrusion', 'McNamara'),
      P('Pog to N-perpendicular', 'PogToNperp', 'mm', '−2 ± 4', -6, 2, 'Mandibular retrusion', 'Mandibular protrusion', 'McNamara'),
      P('SN–Pog', 'SNPog', '°', '80 ± 3', 77, 83, 'Retruded bony chin', 'Prominent bony chin', 'Steiner'),
      P('Facial angle (FH–NPog)', 'FacialAngle', '°', '87.8 ± 3.6', 84.2, 91.4, 'Retrognathic mandible', 'Prognathic mandible', 'Downs'),
      P('Angle of convexity (N-A-Pog)', 'Convexity', '°', '0 ± 5', -5, 5, 'Concave profile (Class III)', 'Convex profile (Class II)', 'Downs'),
      P('A-B plane angle', 'ABPlane', '°', '−4.6 ± 4', -8.6, -0.6, 'Increased Class II discrepancy', 'Class III tendency', 'Downs'),
      P('Cranial base (N-S-Ba)', 'NSBa', '°', '130 ± 6', 124, 136, 'Acute cranial base flexure', 'Obtuse cranial base flexure', 'Björk'),
      P('Co–A (effective maxilla)', 'CoA', 'mm', '85–90 (adult)', 82, 94, 'Short effective maxilla', 'Long effective maxilla', 'McNamara'),
      P('Co–Gn (effective mandible)', 'CoGn', 'mm', '110–120 (adult)', 105, 125, 'Short effective mandible', 'Long effective mandible', 'McNamara'),
      P('Maxillo-mandibular diff', 'MaxMandDiff', 'mm', '25 ± 3', 22, 28, 'Reduced differential (Class II)', 'Increased differential (Class III)', 'McNamara'),
    ],
  },
  {
    id: 'skeletal_vertical',
    title: '2. Skeletal — Vertical & Growth',
    domain: 'ceph',
    rows: [
      P('SN–GoGn', 'SNGoGn', '°', '32 ± 5', 27, 37, 'Horizontal growth pattern', 'Vertical growth pattern', 'Steiner', { quickCore: true }),
      P('SN–GoMe', 'SNGoMe', '°', '32 ± 5', 27, 37, 'Horizontal growth pattern', 'Vertical growth pattern', 'Riedel'),
      P('FMA (FH–GoMe)', 'FMA', '°', '25 ± 5', 20, 30, 'Hypodivergent / deep-bite', 'Hyperdivergent / open-bite', 'Tweed', { quickCore: true }),
      P('SN–FH (Cranial base–FH)', 'SNFH', '°', '7 ± 3', 4, 10, 'Flat cranial base relative to FH', 'Steep cranial base relative to FH', 'Cranial'),
      P('ML–NL (GoMe–Palatal plane)', 'MLNL', '°', '27 ± 4', 23, 31, 'Flat, hypodivergent pattern', 'Steep, hyperdivergent pattern', 'Björk'),
      P('Palatal plane–FH', 'PPFH', '°', '1 ± 3', -2, 4, 'Posterior maxillary tilt', 'Anterior maxillary tilt', 'Downs'),
      P('Occlusal plane–SN', 'OPSN', '°', '14 ± 3', 11, 17, 'Flat occlusal plane', 'Steep occlusal plane', 'Steiner'),
      P('Occlusal plane–FH', 'OPFH', '°', '9.3 ± 3', 6.3, 12.3, 'Flat occlusal plane', 'Steep occlusal plane', 'Downs'),
      P('Y-axis (FH–S-Gn)', 'YAxis', '°', '59.4 ± 3.8', 55.6, 63.2, 'Horizontal growth direction', 'Vertical growth direction', 'Downs'),
      P('SN–S-Gn', 'SNGn', '°', '66 ± 3', 63, 69, 'Horizontal growth direction', 'Vertical growth direction', 'Steiner'),
      P('Saddle angle (N-S-Ar)', 'NSAr', '°', '123 ± 5', 118, 128, 'Anterior condylar position', 'Posterior condylar position', 'Jarabak'),
      P('Articular angle (S-Ar-Go)', 'SArGo', '°', '143 ± 6', 137, 149, 'Prognathic tendency', 'Retrognathic tendency', 'Jarabak'),
      P('Gonial angle (Ar-Go-Me)', 'ArGoMe', '°', '130 ± 7', 123, 137, 'Square, hypodivergent angle', 'Obtuse, hyperdivergent angle', 'Jarabak'),
      P('Björk sum', 'BjorkSum', '°', '396 ± 6', 390, 402, 'Counter-clockwise rotation', 'Clockwise vertical rotation', 'Björk'),
      P('Upper gonial (N-Go-Ar)', 'NGoAr', '°', '53 ± 5', 48, 58, 'Reduced ramus divergence', 'Increased ramus divergence', 'Jarabak'),
      P('Lower gonial (N-Go-Me)', 'NGoMe', '°', '73 ± 5', 68, 78, 'Reduced corpus divergence', 'Increased corpus divergence', 'Jarabak'),
      P('Upper anterior face (N-ANS)', 'UAFHpct', '%', '45 ± 2', 43, 47, 'Reduced upper face share', 'Increased upper face share', 'Proportional'),
      P('Lower anterior face (ANS-Me)', 'LAFHpct', '%', '55 ± 2', 53, 57, 'Decreased lower face height', 'Increased lower face height', 'Proportional'),
      P('Jarabak ratio (S-Go / N-Me)', 'Jarabak', '%', '62–65', 62, 65, 'Vertical / long-face growth', 'Horizontal / short-face growth', 'Jarabak'),
      P('Total anterior height (N-Me)', 'TAFHmm', 'mm', '120–130 (adult)', 115, 135, 'Short total face height', 'Long total face height', 'Linear'),
      P('Posterior face height (S-Go)', 'PFHmm', 'mm', '79–85 (adult)', 75, 90, 'Short ramus height', 'Long ramus height', 'Linear'),
    ],
  },
  {
    id: 'dental',
    title: '3. Dental Analysis',
    domain: 'ceph',
    rows: [
      P('U1 to SN', 'U1SN', '°', '103 ± 6', 97, 109, 'Retroclined upper incisors', 'Proclined upper incisors', 'Steiner', { quickCore: true }),
      P('U1 to Palatal plane', 'U1PP', '°', '110 ± 6', 104, 116, 'Retroclined upper incisors', 'Proclined upper incisors', 'Björk'),
      P('U1 to N-A (angle)', 'U1NAang', '°', '22 ± 5', 17, 27, 'Retroclined upper incisors', 'Proclined upper incisors', 'Steiner'),
      P('U1 to N-A (distance)', 'U1NAmm', 'mm', '4 ± 2', 2, 6, 'Retruded upper incisors', 'Protruded upper incisors', 'Steiner'),
      P('IMPA (L1–GoMe)', 'IMPA', '°', '93 ± 7', 86, 100, 'Retroclined lower incisors', 'Proclined lower incisors', 'Tweed', { quickCore: true }),
      P('FMIA (L1 to FH)', 'FMIA', '°', '65 ± 5', 60, 70, 'Proclined lower incisors', 'Retroclined lower incisors', 'Tweed'),
      P('L1 to N-B (angle)', 'L1NBang', '°', '25 ± 5', 20, 30, 'Retroclined lower incisors', 'Proclined lower incisors', 'Steiner'),
      P('L1 to N-B (distance)', 'L1NBmm', 'mm', '4 ± 2', 2, 6, 'Retruded lower incisors', 'Protruded lower incisors', 'Steiner'),
      P('Pog to N-B', 'PogNBmm', 'mm', '2 ± 2', 0, 4, 'Deficient chin prominence', 'Prominent chin (Holdaway)', 'Holdaway'),
      P('Interincisal angle', 'Interincisal', '°', '131 ± 9', 122, 140, 'Bimaxillary proclination', 'Upright / retroclined incisors', 'Downs', { quickCore: true }),
      P('Overjet', 'Overjet', 'mm', '2.5 ± 2.5', 0, 5, 'Edge-to-edge / reverse overjet', 'Increased overjet', 'Clinical'),
      P('Overbite', 'Overbite', 'mm', '2.5 ± 2', 0, 4.5, 'Anterior open bite', 'Deep overbite', 'Clinical'),
    ],
  },
  {
    id: 'soft_tissue',
    title: '4. Soft Tissue & Holdaway Lip Strain',
    domain: 'ceph',
    rows: [
      P('Nasolabial angle', 'Nasolabial', '°', '102 ± 8', 94, 110, 'Acute / protrusive upper lip', 'Obtuse / retrusive upper lip', 'Burstone', { quickCore: true }),
      P('Upper lip to E-plane', 'ULE', 'mm', '−4 ± 2', -6, -2, 'Retrusive upper lip', 'Protrusive upper lip', 'Ricketts', { quickCore: true }),
      P('Lower lip to E-plane', 'LLE', 'mm', '−2 ± 2', -4, 0, 'Retrusive lower lip', 'Protrusive lower lip', 'Ricketts', { quickCore: true }),
      P("Soft-tissue convexity (G-Sn-Pog')", 'SoftConvexity', '°', '12 ± 4', 8, 16, 'Flat / concave soft profile', 'Convex soft profile', 'Burstone'),
      P("Total facial convexity (G-Pn-Pog')", 'TotalConvexity', '°', '25 ± 5', 20, 30, 'Reduced nasal prominence', 'Increased nasal prominence', 'Burstone'),
      P('Labiomental angle', 'Labiomental', '°', '120 ± 10', 110, 130, 'Deep mentolabial sulcus', 'Shallow mentolabial sulcus', 'Burstone'),
      P('Z-angle (Merrifield)', 'ZAngle', '°', '75 ± 5', 70, 80, 'Protrusive lips / convex profile', 'Retrusive lips / flat profile', 'Merrifield'),
      P('Basic upper lip thickness', 'ULbasic', 'mm', '15 ± 2', 13, 17, 'Thin upper lip', 'Thick upper lip', 'Holdaway'),
      P('Upper lip at vermilion', 'ULverm', 'mm', '13.5 ± 2', 11.5, 15.5, 'Thin / stretched vermilion', 'Thick / redundant vermilion', 'Holdaway'),
      P('Upper lip strain', 'ULstrain', 'mm', '1 ± 2', -1, 3, 'Lip redundancy', 'Strained over protrusive incisors', 'Holdaway'),
    ],
  },
  {
    id: 'arnett_tvl',
    title: '5. Arnett — True Vertical Line (TVL) Projections',
    domain: 'ceph',
    rows: [
      P('Glabella to TVL', 'tvlG', 'mm', 'F −8.5 · M −8.0', -11, -6, 'Sloping forehead', 'Prominent forehead', 'Arnett'),
      P('Orbital rim to TVL', 'tvlOR', 'mm', 'F −18.7 · M −22.4', -25, -17, 'Deficient orbital rim', 'Prominent orbital rim', 'Arnett'),
      P('Nasal projection to TVL', 'tvlNP', 'mm', 'F 16.0 · M 17.4', 14.5, 19.5, 'Short nasal projection', 'Long nasal projection', 'Arnett'),
      P('Soft tissue A to TVL', 'tvlA', 'mm', 'F −0.1 · M −0.3', -1.5, 1.5, 'Retruded soft A', 'Protruded soft A', 'Arnett'),
      P('Upper lip anterior to TVL', 'tvlULA', 'mm', 'F 3.7 · M 3.3', 2.0, 5.0, 'Retrusive upper lip', 'Protrusive upper lip', 'Arnett'),
      P('Mx1 tip to TVL', 'tvlMx1', 'mm', 'F −9.2 · M −12.1', -14.5, -7.0, 'Retruded upper incisor', 'Protruded upper incisor', 'Arnett'),
      P('Md1 tip to TVL', 'tvlMd1', 'mm', 'F −12.4 · M −15.4', -17.5, -10.0, 'Retruded lower incisor', 'Protruded lower incisor', 'Arnett'),
      P('Lower lip anterior to TVL', 'tvlLLA', 'mm', 'F 1.9 · M 1.0', -0.5, 3.5, 'Retrusive lower lip', 'Protrusive lower lip', 'Arnett'),
      P('Soft B point to TVL', 'tvlB', 'mm', 'F −5.3 · M −7.1', -9.0, -3.5, 'Retruded soft B', 'Protruded soft B', 'Arnett'),
      P("Soft Pog' to TVL", 'tvlPog', 'mm', 'F −2.6 · M −3.5', -5.5, -0.5, 'Retrusive soft chin', 'Prominent soft chin', 'Arnett'),
    ],
  },
];

export const PHOTO_SECTION: AnalysisSectionDef = {
  id: 'photographic',
  title: '6. Photographic Facial Analysis',
  domain: 'photo',
  rows: [
    P('Upper facial third (Tr–G)', 'thirdU', '%', '33 ± 3', 30, 36, 'Short upper third', 'Tall upper third', 'Photographic'),
    P('Middle facial third (G–Sn)', 'thirdM', '%', '33 ± 3', 30, 36, 'Short midface', 'Long midface', 'Photographic'),
    P("Lower facial third (Sn–Me')", 'thirdL', '%', '33 ± 3', 30, 36, 'Short lower face', 'Long lower face', 'Photographic'),
    P('Upper lip / lower third', 'ulRatio', '%', '33 ± 3', 30, 36, 'Short upper lip share', 'Long upper lip share', 'Photographic'),
    P('Lower lip–chin / lower third', 'llRatio', '%', '67 ± 3', 64, 70, 'Reduced chin-lip share', 'Increased chin-lip share', 'Photographic'),
    P('Nasofacial angle', 'nasofacial', '°', '35 ± 5', 30, 40, 'Flat nasal bridge', 'Prominent nasal bridge', 'Powell'),
    P('Nasomental angle', 'nasomental', '°', '126 ± 6', 120, 132, 'Prominent nose / retrusive chin', 'Flat nose / prominent chin', 'Powell'),
    P('Mentocervical angle', 'mentocervical', '°', '85 ± 7', 80, 95, 'Acute submental contour', 'Obtuse / blunted throat angle', 'Powell'),
    P('Lip–chin–throat angle', 'lipChinThroat', '°', '95 ± 10', 85, 105, 'Acute / prominent chin', 'Obtuse / weak chin projection', 'Legan'),
    P('Nasolabial angle (photo)', 'nasolabialP', '°', '102 ± 8', 94, 110, 'Acute / protrusive upper lip', 'Obtuse / retrusive upper lip', 'Photographic'),
    P('Labiomental angle (photo)', 'labiomentalP', '°', '120 ± 10', 110, 130, 'Deep labiomental fold', 'Shallow labiomental fold', 'Photographic'),
    P("Facial convexity (G–Sn–Pog')", 'convexityP', '°', '12 ± 4', 8, 16, 'Concave facial profile', 'Convex facial profile', 'Legan'),
    P('Facial plane tilt to vertical', 'facialTilt', '°', '5 ± 4', 1, 9, 'Forward / prognathic tilt', 'Backward / retrognathic tilt', 'Photographic'),
    P('Nasal projection (Goode)', 'goodeRatio', '%', '55–60', 55, 60, 'Under-projected nasal tip', 'Over-projected nasal tip', 'Goode'),
    P("Nasal height (N'–Sn)", 'nasalHeight', 'mm', '45–60', 45, 60, 'Short nasal height', 'Long nasal height', 'Photographic'),
    P('Canthal tilt (En–Ex)', 'canthalTilt', '°', '2–8', 2, 8, 'Negative / flat canthal tilt', 'Steep positive canthal tilt', 'Photographic'),
    P('Ear length (Sa–Sba)', 'earLength', 'mm', '55–66', 55, 66, 'Short auricular height', 'Long auricular height', 'Photographic'),
    P('Ear length / nasal height', 'earFace', '%', '95–110', 95, 110, 'Ear shorter than midface', 'Ear longer than midface', 'Photographic'),
    P("Throat length (Pog'–C)", 'throatLen', 'mm', '35–50', 35, 50, 'Short submental length', 'Long submental length', 'Photographic'),
    P("Lower face height (Sn–Me')", 'lowerFaceMM', 'mm', '60–75', 60, 75, 'Short lower face height', 'Long lower face height', 'Photographic'),
  ],
};

export interface NormOverride {
  normTxt: string;
  lo: number;
  hi: number;
}

export interface NormPackDef {
  id: NormPackId;
  label: string;
  shortLabel: string;
  note: string;
  overrides: Record<string, NormOverride>;
}

export const NORM_PACKS: Record<NormPackId, NormPackDef> = {
  default: {
    id: 'default',
    label: 'Composite Default (Caucasian)',
    shortLabel: 'Default',
    note: 'Standard composite orthodontic norms (Steiner, Downs, Tweed, Jarabak, McNamara, Ricketts, Burstone, Arnett).',
    overrides: {},
  },
  adult_male: {
    id: 'adult_male',
    label: 'Adult Male (Jacobson + Arnett)',
    shortLabel: 'Male',
    note: 'Male Wits (−1 ± 2 mm) and Arnett male TVL soft-tissue projections and lip thickness norms.',
    overrides: {
      Wits: { normTxt: '−1 ± 2', lo: -3, hi: 1 },
      tvlG: { normTxt: '−8.0 ± 2.5', lo: -10.5, hi: -5.5 },
      tvlOR: { normTxt: '−22.4 ± 2.7', lo: -25.1, hi: -19.7 },
      tvlNP: { normTxt: '17.4 ± 1.7', lo: 15.7, hi: 19.1 },
      tvlA: { normTxt: '−0.3 ± 1.0', lo: -1.3, hi: 0.7 },
      tvlULA: { normTxt: '3.3 ± 1.7', lo: 1.6, hi: 5.0 },
      tvlMx1: { normTxt: '−12.1 ± 1.8', lo: -13.9, hi: -10.3 },
      tvlMd1: { normTxt: '−15.4 ± 1.9', lo: -17.3, hi: -13.5 },
      tvlLLA: { normTxt: '1.0 ± 2.2', lo: -1.2, hi: 3.2 },
      tvlB: { normTxt: '−7.1 ± 1.6', lo: -8.7, hi: -5.5 },
      tvlPog: { normTxt: '−3.5 ± 1.8', lo: -5.3, hi: -1.7 },
      ULbasic: { normTxt: '14.8 ± 1.4', lo: 13.4, hi: 16.2 },
      Nasolabial: { normTxt: '106.4 ± 7.7', lo: 98.7, hi: 114.1 },
    },
  },
  adult_female: {
    id: 'adult_female',
    label: 'Adult Female (Jacobson + Arnett)',
    shortLabel: 'Female',
    note: 'Female Wits (0 ± 2 mm) and Arnett female TVL soft-tissue projections and lip thickness norms.',
    overrides: {
      Wits: { normTxt: '0 ± 2', lo: -2, hi: 2 },
      tvlG: { normTxt: '−8.5 ± 2.4', lo: -10.9, hi: -6.1 },
      tvlOR: { normTxt: '−18.7 ± 2.0', lo: -20.7, hi: -16.7 },
      tvlNP: { normTxt: '16.0 ± 1.4', lo: 14.6, hi: 17.4 },
      tvlA: { normTxt: '−0.1 ± 1.0', lo: -1.1, hi: 0.9 },
      tvlULA: { normTxt: '3.7 ± 1.2', lo: 2.5, hi: 4.9 },
      tvlMx1: { normTxt: '−9.2 ± 2.2', lo: -11.4, hi: -7.0 },
      tvlMd1: { normTxt: '−12.4 ± 2.2', lo: -14.6, hi: -10.2 },
      tvlLLA: { normTxt: '1.9 ± 1.4', lo: 0.5, hi: 3.3 },
      tvlB: { normTxt: '−5.3 ± 1.5', lo: -6.8, hi: -3.8 },
      tvlPog: { normTxt: '−2.6 ± 1.9', lo: -4.5, hi: -0.7 },
      ULbasic: { normTxt: '12.6 ± 1.8', lo: 10.8, hi: 14.4 },
      Nasolabial: { normTxt: '103.5 ± 6.8', lo: 96.7, hi: 110.3 },
    },
  },
  indian: {
    id: 'indian',
    label: 'Indian Population Norms',
    shortLabel: 'Indian',
    note: 'Adjusted dentoalveolar and soft-tissue norms reflecting naturally fuller lips and slightly more proclined incisors in Indian adults.',
    overrides: {
      U1SN: { normTxt: '108 ± 5', lo: 103, hi: 113 },
      U1NAang: { normTxt: '25 ± 5', lo: 20, hi: 30 },
      U1NAmm: { normTxt: '5.5 ± 2', lo: 3.5, hi: 7.5 },
      IMPA: { normTxt: '97 ± 6', lo: 91, hi: 103 },
      L1NBang: { normTxt: '28 ± 5', lo: 23, hi: 33 },
      L1NBmm: { normTxt: '5.5 ± 2', lo: 3.5, hi: 7.5 },
      Interincisal: { normTxt: '124 ± 8', lo: 116, hi: 132 },
      ULE: { normTxt: '−2 ± 2', lo: -4, hi: 0 },
      LLE: { normTxt: '0 ± 2', lo: -2, hi: 2 },
      Nasolabial: { normTxt: '98 ± 8', lo: 90, hi: 106 },
    },
  },
  asian: {
    id: 'asian',
    label: 'East Asian Norms',
    shortLabel: 'Asian',
    note: 'Adjusted skeletal convexity, incisor inclination, and Ricketts E-line norms for East Asian populations.',
    overrides: {
      ANB: { normTxt: '3 ± 2', lo: 1, hi: 5 },
      U1SN: { normTxt: '107 ± 5', lo: 102, hi: 112 },
      IMPA: { normTxt: '96 ± 6', lo: 90, hi: 102 },
      Interincisal: { normTxt: '124 ± 7', lo: 117, hi: 131 },
      ULE: { normTxt: '−1 ± 2', lo: -3, hi: 1 },
      LLE: { normTxt: '+1 ± 2', lo: -1, hi: 3 },
      Nasolabial: { normTxt: '96 ± 8', lo: 88, hi: 104 },
    },
  },
};

export function resolveParamNorm(
  param: ParameterDef,
  packId: NormPackId
): { normTxt: string; lo: number; hi: number; adjusted: boolean } {
  const override = NORM_PACKS[packId]?.overrides[param.key];
  if (override) {
    return { ...override, adjusted: true };
  }
  return { normTxt: param.normTxt, lo: param.lo, hi: param.hi, adjusted: false };
}

export type MeasurementStatus =
  | 'low'
  | 'borderline_low'
  | 'normal'
  | 'borderline_high'
  | 'high'
  | 'na';

export type VtoDeltaTrajectory = 'improved' | 'neutral' | 'worsened';

export interface EvaluatedMeasurement {
  param: ParameterDef;
  value: number | null;
  status: MeasurementStatus;
  interpretation: string;
  normTxt: string;
  adjusted: boolean;
  needsCalibration: boolean;
}

/** Rounds to 1 decimal place and eliminates -0.0 artifacts. */
export function round1(v: number): number {
  const r = Math.round(v * 10) / 10;
  return r === 0 ? 0 : r;
}

/**
 * Computes the displayed delta from the 1-decimal rounded T1 and T2 endpoints
 * so printed tables always satisfy T1 + Delta === T2 to 0.1 precision.
 */
export function computeDisplayDelta(
  t1: number | null | undefined,
  t2: number | null | undefined
): number | null {
  if (
    typeof t1 !== 'number' ||
    !Number.isFinite(t1) ||
    typeof t2 !== 'number' ||
    !Number.isFinite(t2)
  ) {
    return null;
  }
  return round1(round1(t2) - round1(t1));
}

/**
 * Computes a tight, clinically calibrated borderline band just outside [lo, hi]
 * so a measurement 0.1% or 0.2° outside the norm is flagged as Borderline rather
 * than severe pathology.
 */
export function computeBorderlineTolerance(
  lo: number,
  hi: number,
  unit: '°' | 'mm' | '%'
): number {
  const span = Math.max(0.5, hi - lo);
  if (unit === '%') return Math.min(1.0, Math.max(0.5, span * 0.25));
  if (unit === 'mm') return Math.min(0.6, Math.max(0.3, span * 0.15));
  return Math.min(1.0, Math.max(0.4, span * 0.15));
}

/**
 * Classifies whether a VTO change (T1 -> T2) moves a parameter toward its
 * physiological norm band ('improved'), stays within norm/unchanged ('neutral'),
 * or moves further outside norm ('worsened').
 */
export function classifyVtoDeltaTrajectory(
  paramKey: string,
  t1: number | null | undefined,
  t2: number | null | undefined,
  packId: NormPackId = 'default'
): VtoDeltaTrajectory {
  const dispDelta = computeDisplayDelta(t1, t2);
  if (
    typeof t1 !== 'number' ||
    typeof t2 !== 'number' ||
    dispDelta === null ||
    Math.abs(dispDelta) < 0.05
  ) {
    return 'neutral';
  }
  const allParams = [...CEPH_SECTIONS.flatMap((s) => s.rows), ...PHOTO_SECTION.rows];
  const def = allParams.find((p) => p.key === paramKey);
  if (!def || def.infoOnly) return 'neutral';
  const { lo, hi } = resolveParamNorm(def, packId);
  const distOut = (v: number) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  const d1 = distOut(t1);
  const d2 = distOut(t2);
  if (d1 < 1e-6 && d2 < 1e-6) return 'neutral';
  if (d2 < d1 - 0.05) return 'improved';
  if (d2 > d1 + 0.05) return 'worsened';
  return 'neutral';
}

export function evaluateMeasurement(
  param: ParameterDef,
  value: number | null | undefined,
  packId: NormPackId,
  calibrated: boolean
): EvaluatedMeasurement {
  const norm = resolveParamNorm(param, packId);
  if (value === null || value === undefined || Number.isNaN(value)) {
    const needsCal = Boolean(param.requiresCalibration && !calibrated);
    return {
      param,
      value: null,
      status: 'na',
      interpretation: needsCal ? 'Calibrate mm scale' : 'Place landmarks',
      normTxt: norm.normTxt,
      adjusted: norm.adjusted,
      needsCalibration: needsCal,
    };
  }
  if (param.infoOnly) {
    return {
      param,
      value,
      status: 'normal',
      interpretation: 'Reference value',
      normTxt: norm.normTxt,
      adjusted: norm.adjusted,
      needsCalibration: false,
    };
  }
  const tol = computeBorderlineTolerance(norm.lo, norm.hi, param.unit);
  if (value < norm.lo) {
    const isBorderline = value >= norm.lo - tol;
    return {
      param,
      value,
      status: isBorderline ? 'borderline_low' : 'low',
      interpretation: isBorderline
        ? `Borderline low · ${param.lowLabel}`
        : param.lowLabel,
      normTxt: norm.normTxt,
      adjusted: norm.adjusted,
      needsCalibration: false,
    };
  }
  if (value > norm.hi) {
    const isBorderline = value <= norm.hi + tol;
    return {
      param,
      value,
      status: isBorderline ? 'borderline_high' : 'high',
      interpretation: isBorderline
        ? `Borderline high · ${param.highLabel}`
        : param.highLabel,
      normTxt: norm.normTxt,
      adjusted: norm.adjusted,
      needsCalibration: false,
    };
  }
  return {
    param,
    value,
    status: 'normal',
    interpretation: 'Within normal range',
    normTxt: norm.normTxt,
    adjusted: norm.adjusted,
    needsCalibration: false,
  };
}

// =========================================================================
// WORKSPACE STATE TYPES
// =========================================================================

export type CephDepthMode = 'quick' | 'deep';
export type CephCanvasViewMode = 'ceph' | 'blend' | 'photo';

export interface PhotoOverlayTransform {
  /** Translation offset in canvas pixels */
  tx: number;
  ty: number;
  /** Uniform scale multiplier */
  scale: number;
  /** Rotation in radians */
  rotRad: number;
  /** Overlay alpha (0..1) in blend mode */
  opacity: number;
  /** Mirror photo horizontally across canvas center when photo faces opposite to ceph */
  flipX?: boolean;
}

export type CephGrowthPattern = 'anterior' | 'neutral' | 'posterior';
export type CephGrowthVelocity = 'female' | 'male' | 'peak';

export interface CephVtoPlanData {
  enabled: boolean;
  /** Upper incisor anteroposterior movement in mm (+ protraction, - retraction) */
  u1ApMm: number;
  /** Upper incisor vertical movement in mm (+ intrusion/superior, - extrusion/inferior) */
  u1VertMm: number;
  /** Upper incisor crown torque change in degrees (+ proclination, - uprighting) */
  u1TorqueDeg: number;
  /** Lower incisor anteroposterior movement in mm (+ protraction, - retraction) */
  l1ApMm: number;
  /** Lower incisor vertical movement in mm (+ extrusion/superior, - intrusion/inferior) */
  l1VertMm?: number;
  /** Lower incisor crown torque change in degrees (+ proclination, - uprighting) */
  l1TorqueDeg: number;
  /** Mandibular autorotation in degrees (- CCW bite closure / chin advance, + CW opening) */
  mandAutorotDeg: number;
  /** Optional Le Fort I maxillary AP movement in mm */
  lefortApMm: number;
  /** Optional Le Fort I maxillary vertical movement in mm (+ impaction/superior, - downgraft) */
  lefortVertMm: number;
  /** Optional BSSO / functional mandibular AP advancement/setback in mm */
  bssoApMm: number;
  /** Optional BSSO vertical mandibular shift in mm (+ superior/impaction, - inferior/lengthening) */
  bssoVertMm?: number;
  /** Optional genioplasty AP chin movement in mm */
  genioApMm: number;
  /** Optional genioplasty vertical chin movement in mm (+ vertical reduction/impaction, - lengthening) */
  genioVertMm?: number;
  /** Optional longitudinal craniofacial growth forecast horizon in years (0..4) */
  growthYears?: number;
  /** Bjork craniofacial rotation archetype for growth projection */
  growthPattern?: CephGrowthPattern;
  /** Growth velocity multiplier profile */
  growthVelocity?: CephGrowthVelocity;
  /** Show dimmed T1 ghost tracing beneath T2 prediction */
  showT1Ghost: boolean;
  /** Show compact millimeter shift callout tags next to moved jaws on the canvas */
  showShiftTags?: boolean;
}

export const DEFAULT_CEPH_VTO_PLAN: CephVtoPlanData = {
  enabled: false,
  u1ApMm: 0,
  u1VertMm: 0,
  u1TorqueDeg: 0,
  l1ApMm: 0,
  l1VertMm: 0,
  l1TorqueDeg: 0,
  mandAutorotDeg: 0,
  lefortApMm: 0,
  lefortVertMm: 0,
  bssoApMm: 0,
  bssoVertMm: 0,
  genioApMm: 0,
  genioVertMm: 0,
  growthYears: 0,
  growthPattern: 'neutral',
  growthVelocity: 'female',
  showT1Ghost: true,
  showShiftTags: true,
};

export interface CephTraceLayerVisibility {
  cranialBase: boolean;
  skeletalAp: boolean;
  verticalPlanes: boolean;
  dentalAxes: boolean;
  softTissue: boolean;
  arnettTvl: boolean;
  photoGuides: boolean;
  angleArcs: boolean;
}

export const DEFAULT_TRACE_LAYERS: CephTraceLayerVisibility = {
  cranialBase: true,
  skeletalAp: true,
  verticalPlanes: true,
  dentalAxes: true,
  softTissue: true,
  arnettTvl: false,
  photoGuides: true,
  angleArcs: true,
};

export interface CephWorkspaceState {
  landmarks: Record<string, Point2D>;
  photoLandmarks: Record<string, Point2D>;
  calibrationMm: number | null;
  photoCalibrationMm?: number | null;
  normPack: NormPackId;
  depthMode: CephDepthMode;
  viewMode: CephCanvasViewMode;
  photoTransform: PhotoOverlayTransform;
  traceLayers: CephTraceLayerVisibility;
  radiographFilter: 'original' | 'radiograph_crisp' | 'inverted_xray';
  tracingOnly: boolean;
  labelMode: 'abbr' | 'full' | 'none';
  caseNotes: string;
  vto?: CephVtoPlanData;
  /** Independent radiograph layer opacity (0..1, defaults to 1) */
  cephOpacity?: number;
  /** Independent tracing overlay opacity (0..1, defaults to 1) */
  tracingOpacity?: number;
  /** Master toggle for cephalometric & VTO tracing lines (defaults to true) */
  showTracings?: boolean;
  /** Master toggle for landmark dots & handles in doctor view (defaults to true) */
  showLandmarks?: boolean;
}

export const DEFAULT_PHOTO_TRANSFORM: PhotoOverlayTransform = {
  tx: 0,
  ty: 0,
  scale: 1,
  rotRad: 0,
  opacity: 0.52,
  flipX: false,
};

// =========================================================================
// PURE GEOMETRY HELPERS (Facing-Direction Invariant)
// =========================================================================

const sub = (a: Point2D, b: Point2D): Point2D => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Point2D, b: Point2D): number => a.x * b.x + a.y * b.y;
const len = (v: Point2D): number => Math.hypot(v.x, v.y);
const dist = (a: Point2D, b: Point2D): number => Math.hypot(a.x - b.x, a.y - b.y);
const norm = (v: Point2D): Point2D => {
  const m = len(v);
  return m < 1e-8 ? { x: 0, y: 0 } : { x: v.x / m, y: v.y / m };
};

export function angleBetweenVectorsDeg(u: Point2D, v: Point2D): number | null {
  const mu = len(u);
  const mv = len(v);
  if (mu < 1e-6 || mv < 1e-6) return null;
  const c = Math.max(-1, Math.min(1, dot(u, v) / (mu * mv)));
  return (Math.acos(c) * 180) / Math.PI;
}

export function angle3PtsDeg(a: Point2D | undefined, vertex: Point2D | undefined, c: Point2D | undefined): number | null {
  if (!a || !vertex || !c) return null;
  return angleBetweenVectorsDeg(sub(a, vertex), sub(c, vertex));
}

export function acuteAngleLinesDeg(
  a1: Point2D | undefined,
  a2: Point2D | undefined,
  b1: Point2D | undefined,
  b2: Point2D | undefined
): number | null {
  if (!a1 || !a2 || !b1 || !b2) return null;
  const deg = angleBetweenVectorsDeg(sub(a2, a1), sub(b2, b1));
  if (deg === null) return null;
  return deg > 90 ? 180 - deg : deg;
}

export function projectPointOntoLine(pt: Point2D, a: Point2D, b: Point2D): Point2D {
  const ab = sub(b, a);
  const denom = dot(ab, ab);
  if (denom < 1e-8) return { x: a.x, y: a.y };
  const t = dot(sub(pt, a), ab) / denom;
  return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}

/**
 * Automatically detects whether the patient's profile faces right (+1) or left (-1).
 * Uses a weighted multi-landmark majority consensus across cranial, skeletal, and
 * soft-tissue posterior-to-anterior pairs so a single misplaced landmark (e.g. a stray
 * Sella or Pronasale) can NEVER invert the entire cephalogram or VTO direction.
 */
export function detectFacingDirection(
  landmarks: Record<string, Point2D | undefined>
): 1 | -1 {
  const weightedPairs: Array<[string, string, number]> = [
    // Major long-span cranial & skeletal pairs
    ['Po', 'Or', 2.0],
    ['Po', 'N', 2.0],
    ['Po', 'A', 2.0],
    ['Go', 'Pog', 2.0],
    ['Go', 'B', 1.8],
    ['Go', 'Me', 1.6],
    ['S', 'N', 1.6],
    ['PNS', 'ANS', 1.5],
    ['OcP', 'OcA', 1.5],
    ['Ar', 'A', 1.5],
    ['Ar', 'Pog', 1.5],
    // Soft-tissue & photo-space pairs
    ['Tr', 'Pn', 1.6],
    ['Sa', 'Pn', 1.5],
    ['Po', 'Pn', 1.4],
    ['Go', "Pog'", 1.4],
    ['C', "Pog'", 1.3],
    ['G', 'Pn', 1.1],
    ['Sn', 'Pn', 1.1],
    ["OR'", 'Pn', 1.1],
    ["Pog'", 'Pn', 0.9],
    ["Me'", 'Pn', 0.9],
    ['UL', 'Pn', 0.8],
    ['LL', 'Pn', 0.8],
  ];

  let score = 0;
  let votes = 0;
  for (const [post, ant, weight] of weightedPairs) {
    const pPost = landmarks[post];
    const pAnt = landmarks[ant];
    if (pPost && pAnt) {
      const dx = pAnt.x - pPost.x;
      if (Math.abs(dx) > 4) {
        score += (dx > 0 ? 1 : -1) * weight;
        votes++;
      }
    }
  }
  if (votes === 0) return 1;
  return score >= 0 ? 1 : -1;
}

export interface LandmarkGeometryAnomaly {
  id: string;
  reason: string;
}

/**
 * Flags glaring anatomical landmark placement mistakes (such as Sella accidentally
 * placed anterior to Nasion or Nose Tip placed above Glabella) relative to the
 * skull's multi-landmark facing consensus.
 */
export function detectLandmarkAnomalies(
  landmarks: Record<string, Point2D | undefined>
): LandmarkGeometryAnomaly[] {
  const placedCount = Object.values(landmarks).filter(Boolean).length;
  if (placedCount < 4) return [];

  const f = detectFacingDirection(landmarks);
  const anomalies: LandmarkGeometryAnomaly[] = [];

  const S = landmarks.S;
  const N = landmarks.N;
  if (S && N && (N.x - S.x) * f < -12) {
    anomalies.push({
      id: 'S',
      reason: 'Sella (S) is placed anterior to Nasion — drag S back to Sella Turcica',
    });
  }

  const Po = landmarks.Po;
  const Or = landmarks.Or;
  if (Po && Or && (Or.x - Po.x) * f < -12) {
    anomalies.push({
      id: 'Po',
      reason: 'Porion (Po) is placed anterior to Orbitale — check ear canal landmark',
    });
  }

  const Go = landmarks.Go;
  const Pog = landmarks.Pog;
  if (Go && Pog && (Pog.x - Go.x) * f < -12) {
    anomalies.push({
      id: 'Go',
      reason: 'Gonion (Go) is placed anterior to Pogonion — check gonial angle',
    });
  }

  const G = landmarks.G;
  const Pn = landmarks.Pn;
  if (G && Pn && G.y - Pn.y > 14) {
    anomalies.push({
      id: 'Pn',
      reason: 'Pronasale (Pn) is above Glabella — drag Pn down to the nose tip',
    });
  }

  return anomalies;
}

/**
 * Returns mm-per-pixel factor when Cal1, Cal2, and calibrationMm (> 0) are all valid.
 * Returns null otherwise so pixel measurements are NEVER misreported as millimetres.
 */
export function computeMmPerPx(
  landmarks: Record<string, Point2D | undefined>,
  calibrationMm: number | null
): number | null {
  const c1 = landmarks.Cal1;
  const c2 = landmarks.Cal2;
  if (!c1 || !c2 || !calibrationMm || calibrationMm <= 0) return null;
  const d = dist(c1, c2);
  if (d < 4) return null;
  return calibrationMm / d;
}

/**
 * Computes all composite cephalometric measurements (Steiner, Jacobson, McNamara,
 * Downs, Tweed, Björk/Jarabak, Holdaway, Ricketts, Burstone, Merrifield, Arnett TVL).
 */
export function computeCephMeasurements(
  landmarks: Record<string, Point2D | undefined>,
  calibrationMm: number | null
): {
  values: Record<string, number | null>;
  facing: 1 | -1;
  calibrated: boolean;
  mmPerPx: number | null;
} {
  const f = detectFacingDirection(landmarks);
  const mmPerPx = computeMmPerPx(landmarks, calibrationMm);
  const calibrated = mmPerPx !== null;
  const P = (k: string) => landmarks[k];
  const has = (...keys: string[]) => keys.every((k) => Boolean(landmarks[k]));

  const anteriorDir = (a: Point2D, b: Point2D): Point2D => {
    const u = norm(sub(b, a));
    return u.x * f >= 0 ? u : { x: -u.x, y: -u.y };
  };

  const superiorNormal = (a: Point2D, b: Point2D): Point2D => {
    const u = norm(sub(b, a));
    const n1 = { x: -u.y, y: u.x };
    const n2 = { x: u.y, y: -u.x };
    return n1.y <= n2.y ? n1 : n2; // Canvas y points down, so superior has negative y
  };

  const anteriorNormal = (a: Point2D, b: Point2D): Point2D => {
    const u = norm(sub(b, a));
    const n1 = { x: -u.y, y: u.x };
    const n2 = { x: u.y, y: -u.x };
    return n1.x * f >= n2.x * f ? n1 : n2;
  };

  const signedPerpMM = (pt: Point2D, lineA: Point2D, lineB: Point2D): number | null => {
    if (mmPerPx === null) return null;
    const nrm = anteriorNormal(lineA, lineB);
    return dot(nrm, sub(pt, lineA)) * mmPerPx;
  };

  const R: Record<string, number | null> = {};
  for (const sec of CEPH_SECTIONS) {
    for (const row of sec.rows) {
      R[row.key] = null;
    }
  }

  // --- 1. Skeletal — Sagittal ---
  R.SNA = angle3PtsDeg(P('S'), P('N'), P('A'));
  R.SNB = angle3PtsDeg(P('S'), P('N'), P('B'));
  if (R.SNA !== null && R.SNB !== null && has('S', 'N', 'A', 'B')) {
    // Signed ANB: positive when A is anterior to N-B line (standard Steiner convention)
    const nrmNB = anteriorNormal(P('N')!, P('B')!);
    const sign = dot(nrmNB, sub(P('A')!, P('N')!)) >= 0 ? 1 : -1;
    const rawDiff = Math.abs(R.SNA - R.SNB);
    R.ANB = rawDiff * sign;
  } else {
    R.ANB = null;
  }

  R.SNPog = angle3PtsDeg(P('S'), P('N'), P('Pog'));

  // Wits appraisal (AO-BO along occlusal plane)
  if (has('A', 'B', 'OcA', 'OcP') && mmPerPx !== null) {
    const u = anteriorDir(P('OcA')!, P('OcP')!);
    const AO = projectPointOntoLine(P('A')!, P('OcA')!, P('OcP')!);
    const BO = projectPointOntoLine(P('B')!, P('OcA')!, P('OcP')!);
    R.Wits = dot(u, sub(AO, BO)) * mmPerPx;
  } else {
    R.Wits = null;
  }

  // McNamara A and Pog to N-perpendicular (perpendicular to FH through N)
  if (has('N', 'Po', 'Or')) {
    const fh = norm(sub(P('Or')!, P('Po')!));
    const perpEnd: Point2D = { x: P('N')!.x - fh.y * 100, y: P('N')!.y + fh.x * 100 };
    R.AtoNperp = has('A') ? signedPerpMM(P('A')!, P('N')!, perpEnd) : null;
    R.PogToNperp = has('Pog') ? signedPerpMM(P('Pog')!, P('N')!, perpEnd) : null;
  } else {
    R.AtoNperp = null;
    R.PogToNperp = null;
  }

  // Downs Facial Angle (posterior-inferior angle between FH and N-Pog)
  R.FacialAngle = has('Po', 'Or', 'N', 'Pog')
    ? angleBetweenVectorsDeg(sub(P('Po')!, P('Or')!), sub(P('Pog')!, P('N')!))
    : null;

  // Downs Angle of Convexity (N-A-Pog, positive when A is anterior to N-Pog)
  if (has('N', 'A', 'Pog')) {
    const ang = angle3PtsDeg(P('N'), P('A'), P('Pog'));
    if (ang !== null) {
      const side = anteriorNormal(P('N')!, P('Pog')!);
      const s = dot(side, sub(P('A')!, P('N')!)) >= 0 ? 1 : -1;
      R.Convexity = (180 - ang) * s;
    } else {
      R.Convexity = null;
    }
  } else {
    R.Convexity = null;
  }

  // Downs A-B Plane angle (negative when B is posterior to A relative to N-Pog, positive in Class III)
  if (has('N', 'Pog', 'A', 'B')) {
    const mag = acuteAngleLinesDeg(P('N'), P('Pog'), P('A'), P('B'));
    if (mag !== null) {
      const nrm = anteriorNormal(P('N')!, P('Pog')!);
      const s = dot(nrm, sub(P('B')!, P('A')!)) >= 0 ? 1 : -1;
      R.ABPlane = mag * s;
    } else {
      R.ABPlane = null;
    }
  } else {
    R.ABPlane = null;
  }

  R.NSBa = angle3PtsDeg(P('N'), P('S'), P('Ba'));
  R.CoA = has('Co', 'A') && mmPerPx !== null ? dist(P('Co')!, P('A')!) * mmPerPx : null;
  R.CoGn = has('Co', 'Gn') && mmPerPx !== null ? dist(P('Co')!, P('Gn')!) * mmPerPx : null;
  R.MaxMandDiff = R.CoA !== null && R.CoGn !== null ? R.CoGn - R.CoA : null;

  // --- 2. Skeletal — Vertical & Growth ---
  R.SNGoGn = acuteAngleLinesDeg(P('S'), P('N'), P('Go'), P('Gn'));
  R.SNGoMe = acuteAngleLinesDeg(P('S'), P('N'), P('Go'), P('Me'));
  R.FMA = acuteAngleLinesDeg(P('Po'), P('Or'), P('Go'), P('Me'));
  // Signed SN-FH: positive when SN slopes superiorly anteriorly relative to FH (SN-GoMe - FMA === SN-FH)
  if (has('S', 'N', 'Po', 'Or')) {
    const mag = acuteAngleLinesDeg(P('S'), P('N'), P('Po'), P('Or'));
    if (mag !== null) {
      const supFH = superiorNormal(P('Po')!, P('Or')!);
      const uSN = anteriorDir(P('S')!, P('N')!);
      const s = dot(supFH, uSN) >= 0 ? 1 : -1;
      R.SNFH = mag * s;
    } else {
      R.SNFH = null;
    }
  } else {
    R.SNFH = null;
  }
  R.MLNL = acuteAngleLinesDeg(P('ANS'), P('PNS'), P('Go'), P('Me'));
  // Signed Palatal Plane to FH: positive = anterior downward/clockwise tilt, negative = posterior/CCW tilt
  if (has('Po', 'Or', 'ANS', 'PNS')) {
    const mag = acuteAngleLinesDeg(P('Po'), P('Or'), P('ANS'), P('PNS'));
    if (mag !== null) {
      const supFH = superiorNormal(P('Po')!, P('Or')!);
      const infFH = { x: -supFH.x, y: -supFH.y };
      const uPP = anteriorDir(P('PNS')!, P('ANS')!);
      const s = dot(infFH, uPP) >= 0 ? 1 : -1;
      R.PPFH = mag * s;
    } else {
      R.PPFH = null;
    }
  } else {
    R.PPFH = null;
  }
  R.OPSN = acuteAngleLinesDeg(P('S'), P('N'), P('OcA'), P('OcP'));
  R.OPFH = acuteAngleLinesDeg(P('Po'), P('Or'), P('OcA'), P('OcP'));
  R.YAxis = has('Po', 'Or', 'S', 'Gn')
    ? angleBetweenVectorsDeg(anteriorDir(P('Po')!, P('Or')!), sub(P('Gn')!, P('S')!))
    : null;
  R.SNGn = angle3PtsDeg(P('N'), P('S'), P('Gn'));
  R.NSAr = angle3PtsDeg(P('N'), P('S'), P('Ar'));
  R.SArGo = angle3PtsDeg(P('S'), P('Ar'), P('Go'));
  R.ArGoMe = angle3PtsDeg(P('Ar'), P('Go'), P('Me'));
  R.BjorkSum =
    R.NSAr !== null && R.SArGo !== null && R.ArGoMe !== null
      ? R.NSAr + R.SArGo + R.ArGoMe
      : null;
  R.NGoAr = angle3PtsDeg(P('N'), P('Go'), P('Ar'));
  R.NGoMe = angle3PtsDeg(P('N'), P('Go'), P('Me'));

  if (has('N', 'ANS', 'Me')) {
    const uafh = dist(P('N')!, P('ANS')!);
    const lafh = dist(P('ANS')!, P('Me')!);
    const tafh = dist(P('N')!, P('Me')!);
    R.UAFHpct = tafh > 0 ? (uafh / tafh) * 100 : null;
    R.LAFHpct = tafh > 0 ? (lafh / tafh) * 100 : null;
    R.TAFHmm = mmPerPx !== null ? tafh * mmPerPx : null;
  } else {
    R.UAFHpct = null;
    R.LAFHpct = null;
    R.TAFHmm = has('N', 'Me') && mmPerPx !== null ? dist(P('N')!, P('Me')!) * mmPerPx : null;
  }

  if (has('S', 'Go', 'N', 'Me')) {
    const pfh = dist(P('S')!, P('Go')!);
    const afh = dist(P('N')!, P('Me')!);
    R.Jarabak = afh > 0 ? (pfh / afh) * 100 : null;
    R.PFHmm = mmPerPx !== null ? pfh * mmPerPx : null;
  } else {
    R.Jarabak = null;
    R.PFHmm = null;
  }

  // --- 3. Dental ---
  R.U1SN = has('S', 'N', 'U1a', 'U1i')
    ? angleBetweenVectorsDeg(sub(P('S')!, P('N')!), sub(P('U1i')!, P('U1a')!))
    : null;
  R.U1PP = has('ANS', 'PNS', 'U1a', 'U1i')
    ? angleBetweenVectorsDeg(sub(P('PNS')!, P('ANS')!), sub(P('U1i')!, P('U1a')!))
    : null;
  R.IMPA = has('Go', 'Me', 'L1a', 'L1i')
    ? angleBetweenVectorsDeg(sub(P('Go')!, P('Me')!), sub(P('L1i')!, P('L1a')!))
    : null;
  R.FMIA = R.FMA !== null && R.IMPA !== null ? 180 - R.FMA - R.IMPA : null;
  R.Interincisal = has('U1a', 'U1i', 'L1a', 'L1i')
    ? angleBetweenVectorsDeg(sub(P('U1a')!, P('U1i')!), sub(P('L1a')!, P('L1i')!))
    : null;
  // Signed U1-NA & L1-NB angles (negative if crown tip is retroclined posterior to the reference line)
  if (has('N', 'A', 'U1a', 'U1i')) {
    const mag = acuteAngleLinesDeg(P('N'), P('A'), P('U1a'), P('U1i'));
    if (mag !== null) {
      const s = dot(anteriorNormal(P('N')!, P('A')!), sub(P('U1i')!, P('U1a')!)) >= 0 ? 1 : -1;
      R.U1NAang = mag * s;
    } else {
      R.U1NAang = null;
    }
  } else {
    R.U1NAang = null;
  }
  R.U1NAmm = has('N', 'A', 'U1i') ? signedPerpMM(P('U1i')!, P('N')!, P('A')!) : null;
  if (has('N', 'B', 'L1a', 'L1i')) {
    const mag = acuteAngleLinesDeg(P('N'), P('B'), P('L1a'), P('L1i'));
    if (mag !== null) {
      const s = dot(anteriorNormal(P('N')!, P('B')!), sub(P('L1i')!, P('L1a')!)) >= 0 ? 1 : -1;
      R.L1NBang = mag * s;
    } else {
      R.L1NBang = null;
    }
  } else {
    R.L1NBang = null;
  }
  R.L1NBmm = has('N', 'B', 'L1i') ? signedPerpMM(P('L1i')!, P('N')!, P('B')!) : null;
  R.PogNBmm = has('N', 'B', 'Pog') ? signedPerpMM(P('Pog')!, P('N')!, P('B')!) : null;

  // Overjet & Overbite along Occlusal plane (fallback to FH)
  const ojPlaneA = has('OcA', 'OcP') ? P('OcA')! : has('Po', 'Or') ? P('Po')! : null;
  const ojPlaneB = has('OcA', 'OcP') ? P('OcP')! : has('Po', 'Or') ? P('Or')! : null;
  if (ojPlaneA && ojPlaneB && has('U1i', 'L1i') && mmPerPx !== null) {
    const u = anteriorDir(ojPlaneA, ojPlaneB);
    const sup = superiorNormal(ojPlaneA, ojPlaneB);
    R.Overjet = dot(u, sub(P('U1i')!, P('L1i')!)) * mmPerPx;
    R.Overbite = dot(sup, sub(P('L1i')!, P('U1i')!)) * mmPerPx;
  } else {
    R.Overjet = null;
    R.Overbite = null;
  }

  // --- 4. Soft Tissue & Holdaway Lip Strain ---
  R.Nasolabial = angle3PtsDeg(P('Cm'), P('Sn'), P('UL'));
  R.ULE = has('UL', 'Pn', "Pog'") ? signedPerpMM(P('UL')!, P('Pn')!, P("Pog'")!) : null;
  R.LLE = has('LL', 'Pn', "Pog'") ? signedPerpMM(P('LL')!, P('Pn')!, P("Pog'")!) : null;

  // Signed soft-tissue facial convexity (positive = convex when Sn anterior to G-Pog', negative = concave)
  if (has('G', 'Sn', "Pog'")) {
    const gSnPog = angle3PtsDeg(P('G'), P('Sn'), P("Pog'"));
    if (gSnPog !== null) {
      const side = anteriorNormal(P('G')!, P("Pog'")!);
      const s = dot(side, sub(P('Sn')!, P('G')!)) >= 0 ? 1 : -1;
      R.SoftConvexity = (180 - gSnPog) * s;
    } else {
      R.SoftConvexity = null;
    }
  } else {
    R.SoftConvexity = null;
  }
  if (has('G', 'Pn', "Pog'")) {
    const gPnPog = angle3PtsDeg(P('G'), P('Pn'), P("Pog'"));
    if (gPnPog !== null) {
      const side = anteriorNormal(P('G')!, P("Pog'")!);
      const s = dot(side, sub(P('Pn')!, P('G')!)) >= 0 ? 1 : -1;
      R.TotalConvexity = (180 - gPnPog) * s;
    } else {
      R.TotalConvexity = null;
    }
  } else {
    R.TotalConvexity = null;
  }
  R.Labiomental = angle3PtsDeg(P('LL'), P('Si'), P("Pog'"));

  // Merrifield Z-Angle: inner inferior angle between FH and profile line (Pog' to most procumbent lip)
  if (has('Po', 'Or', "Pog'") && (has('UL') || has('LL'))) {
    let lip = P('UL') || P('LL')!;
    if (has('UL', 'LL')) {
      const ref = anteriorDir(P('Po')!, P('Or')!);
      lip = dot(ref, sub(P('UL')!, P('LL')!)) >= 0 ? P('UL')! : P('LL')!;
    }
    R.ZAngle = angleBetweenVectorsDeg(sub(P('Po')!, P('Or')!), sub(P("Pog'")!, lip));
  } else {
    R.ZAngle = null;
  }

  // Holdaway upper lip thickness & strain
  const antMM = (aFrom: Point2D | undefined, bTo: Point2D | undefined): number | null => {
    if (!aFrom || !bTo || mmPerPx === null) return null;
    const u = has('Po', 'Or') ? anteriorDir(P('Po')!, P('Or')!) : { x: f, y: 0 };
    return dot(u, sub(bTo, aFrom)) * mmPerPx;
  };

  R.ULbasic = antMM(P('Aalv') || P('A'), P("A'") || P('Sn'));
  R.ULverm = antMM(P('U1L') || P('U1i'), P('UL'));
  R.ULstrain = R.ULbasic !== null && R.ULverm !== null ? R.ULbasic - R.ULverm : null;

  // --- 5. Arnett TVL Projections (perpendicular to FH through Sn, fallback to vertical through Sn) ---
  const distFromTVL = (pt: Point2D | undefined): number | null => {
    const sn = P('Sn');
    if (!pt || !sn || mmPerPx === null) return null;
    const tvlTop = has('Po', 'Or')
      ? (() => {
          const sup = superiorNormal(P('Po')!, P('Or')!);
          return { x: sn.x + sup.x * 200, y: sn.y + sup.y * 200 };
        })()
      : { x: sn.x, y: sn.y - 200 };
    return signedPerpMM(pt, sn, tvlTop);
  };

  R.tvlG = distFromTVL(P('G'));
  R.tvlOR = distFromTVL(P("OR'"));
  R.tvlNP = distFromTVL(P('Pn'));
  R.tvlA = distFromTVL(P("A'"));
  R.tvlULA = distFromTVL(P('UL'));
  R.tvlMx1 = distFromTVL(P('U1i'));
  R.tvlMd1 = distFromTVL(P('L1i'));
  R.tvlLLA = distFromTVL(P('LL'));
  R.tvlB = distFromTVL(P('Si'));
  R.tvlPog = distFromTVL(P("Pog'"));

  return { values: R, facing: f, calibrated, mmPerPx };
}

export interface PhotoMeasurementOptions {
  photoCalibrationMm?: number | null;
  photoTransform?: PhotoOverlayTransform;
  isPhotoRegistered?: boolean;
}

/**
 * Computes all 20 Photographic Facial Analysis parameters (`PH_NORMS` from inKD v38).
 * Strictly prefers independent Photo-Space landmarks (`photoLandmarks`) whenever present,
 * falling back to `cephLandmarks` only for legacy unmigrated datasets.
 * Linear mm measurements unlock either via Photo's own calibration (`photoLandmarks.Cal1/Cal2`)
 * OR via scale transferred from a calibrated Ceph (`cephMmPerPx * photoTransform.scale`).
 */
export function computePhotoMeasurements(
  cephLandmarks: Record<string, Point2D | undefined>,
  photoLandmarks: Record<string, Point2D | undefined>,
  calibrationMm: number | null,
  opts?: PhotoMeasurementOptions
): {
  values: Record<string, number | null>;
  calibrated: boolean;
  mmPerPx: number | null;
  scaleSource: 'photo' | 'ceph_registered' | 'none';
} {
  const sharedSoftIds = ['G', 'Pn', 'Cm', 'Sn', 'UL', 'Sto', 'LL', 'Si', "Pog'", "Me'", 'C'];
  const hasIndependentPhotoSoft = sharedSoftIds.some((id) => Boolean(photoLandmarks[id]));

  const merged: Record<string, Point2D | undefined> = hasIndependentPhotoSoft
    ? { ...photoLandmarks }
    : { ...cephLandmarks, ...photoLandmarks };

  // Resolve mm-per-pixel scale in Photo Space:
  // 1. Standalone photo calibration if Cal1 & Cal2 exist on photoLandmarks
  const photoOwnMmPerPx = computeMmPerPx(
    photoLandmarks,
    opts?.photoCalibrationMm ?? calibrationMm
  );
  // 2. Otherwise transfer calibrated Ceph scale using the photo's registration scale factor
  const cephMmPerPx = computeMmPerPx(cephLandmarks, calibrationMm);
  const scaleFactor = opts?.photoTransform?.scale && opts.photoTransform.scale > 0.05
    ? opts.photoTransform.scale
    : 1;

  let mmPerPx: number | null = null;
  let scaleSource: 'photo' | 'ceph_registered' | 'none' = 'none';
  if (photoOwnMmPerPx !== null) {
    mmPerPx = photoOwnMmPerPx;
    scaleSource = 'photo';
  } else if (cephMmPerPx !== null && (!hasIndependentPhotoSoft || opts?.isPhotoRegistered !== false)) {
    // 1 photo pixel spans `scaleFactor` ceph pixels -> `scaleFactor * cephMmPerPx` mm
    mmPerPx = cephMmPerPx * scaleFactor;
    scaleSource = 'ceph_registered';
  }

  const calibrated = mmPerPx !== null;
  const P = (k: string) => merged[k];
  const mm = (px: number): number | null => (mmPerPx !== null ? px * mmPerPx : null);

  const R: Record<string, number | null> = {};
  for (const row of PHOTO_SECTION.rows) {
    R[row.key] = null;
  }
  const Tr = P('Tr');
  const G = P('G');
  const Sn = P('Sn');
  const Me = P("Me'");
  const Sto = P('Sto');
  const Pog = P("Pog'");
  const Pn = P('Pn');
  const Nn = P("N'");
  const Cm = P('Cm');
  const UL = P('UL');
  const LL = P('LL');
  const Si = P('Si');
  const C = P('C');
  const En = P('En');
  const Ex = P('Ex');
  const Sa = P('Sa');
  const Sba = P('Sba');

  if (Tr && G && Sn && Me) {
    const a = dist(Tr, G);
    const b = dist(G, Sn);
    const c = dist(Sn, Me);
    const tot = a + b + c;
    if (tot > 0) {
      R.thirdU = (a / tot) * 100;
      R.thirdM = (b / tot) * 100;
      R.thirdL = (c / tot) * 100;
    }
  }
  if (Sn && Sto && Me) {
    const u = dist(Sn, Sto);
    const l = dist(Sto, Me);
    const t = u + l;
    if (t > 0) {
      R.ulRatio = (u / t) * 100;
      R.llRatio = (l / t) * 100;
    }
  }
  const pf = detectFacingDirection(merged);
  const photoAnteriorNormal = (a: Point2D, b: Point2D): Point2D => {
    const u = norm(sub(b, a));
    const n1 = { x: -u.y, y: u.x };
    const n2 = { x: u.y, y: -u.x };
    return n1.x * pf >= n2.x * pf ? n1 : n2;
  };

  if (G && Pog && Nn && Pn) R.nasofacial = acuteAngleLinesDeg(G, Pog, Nn, Pn);
  if (Nn && Pn && Pog) R.nasomental = angle3PtsDeg(Nn, Pn, Pog);
  // Powell mentocervical angle: allows obtuse (>90°) blunted throat contours instead of folding at 90°
  if (Me && C && G && Pog) R.mentocervical = angleBetweenVectorsDeg(sub(C, Me), sub(G, Pog));
  if (Si && Pog && C) R.lipChinThroat = angle3PtsDeg(Si, Pog, C);
  if (Cm && Sn && UL) R.nasolabialP = angle3PtsDeg(Cm, Sn, UL);
  if (LL && Si && Pog) R.labiomentalP = angle3PtsDeg(LL, Si, Pog);
  if (G && Sn && Pog) {
    const ang = angle3PtsDeg(G, Sn, Pog);
    if (ang !== null) {
      const side = photoAnteriorNormal(G, Pog);
      const s = dot(side, sub(Sn, G)) >= 0 ? 1 : -1;
      R.convexityP = (180 - ang) * s;
    }
  }
  if (G && Pog) {
    // Signed facial plane tilt: positive when Pog' lies posterior to G (backward slope), negative when prognathic
    R.facialTilt = (Math.atan2((G.x - Pog.x) * pf, Math.max(1, Pog.y - G.y)) * 180) / Math.PI;
  }
  if (Nn && Pn && Sn) {
    const nasalH = dist(Nn, Sn);
    const proj = dist(Sn, Pn);
    if (nasalH > 0) R.goodeRatio = (proj / nasalH) * 100;
    R.nasalHeight = mm(nasalH);
  }
  if (En && Ex) {
    // Positive when lateral exocanthion is higher (smaller y) than medial endocanthion
    R.canthalTilt = (Math.atan2(En.y - Ex.y, Math.max(1, Math.abs(En.x - Ex.x))) * 180) / Math.PI;
  }
  if (Sa && Sba) {
    const earPx = dist(Sa, Sba);
    R.earLength = mm(earPx);
    if (Nn && Sn) {
      const nasalPx = dist(Nn, Sn);
      if (nasalPx > 0) R.earFace = (earPx / nasalPx) * 100;
    }
  }
  if (Pog && C) R.throatLen = mm(dist(Pog, C));
  if (Sn && Me) R.lowerFaceMM = mm(dist(Sn, Me));

  return { values: R, calibrated, mmPerPx, scaleSource };
}

/**
 * Computes a 2-point similarity transform (uniform scale, rotation, translation)
 * mapping photo points (pA, pB) cleanly onto ceph anchor points (cA, cB).
 */
export function computeTwoPointRegistration(
  photoA: Point2D,
  photoB: Point2D,
  cephA: Point2D,
  cephB: Point2D,
  opacity = 0.52,
  flipX = false,
  canvasW = 900
): PhotoOverlayTransform | null {
  const res = computeMultiPointRegistration(
    [
      { id: 'A', photo: photoA, ceph: cephA },
      { id: 'B', photo: photoB, ceph: cephB },
    ],
    { opacity, flipX, canvasW }
  );
  return res ? res.transform : null;
}

export interface RegistrationPair {
  id: string;
  photo: Point2D;
  ceph: Point2D;
}

export interface MultiPointRegistrationResult {
  transform: PhotoOverlayTransform;
  rmsPx: number;
  matchedCount: number;
  anchorIds: string[];
}

/**
 * Closed-form 2D Procrustes similarity transform (scale + rotation + translation + optional horizontal flip)
 * that minimizes RMS residual across 2 or more corresponding (Photo -> Ceph) landmark pairs.
 * Exact (0 error) for 2 points; optimal least-squares fit for 3+ points.
 */
export function computeMultiPointRegistration(
  pairs: ReadonlyArray<RegistrationPair>,
  opts?: { opacity?: number; flipX?: boolean; canvasW?: number }
): MultiPointRegistrationResult | null {
  if (pairs.length < 2) return null;
  const opacity = opts?.opacity ?? 0.52;
  const flipX = Boolean(opts?.flipX);
  const canvasW = opts?.canvasW ?? 900;

  // Apply pre-flip in Photo Space if photo faces opposite direction to Ceph
  const srcPts = pairs.map((p) => ({
    x: flipX ? canvasW - p.photo.x : p.photo.x,
    y: p.photo.y,
  }));
  const dstPts = pairs.map((p) => ({ x: p.ceph.x, y: p.ceph.y }));

  const n = pairs.length;
  let meanSx = 0;
  let meanSy = 0;
  let meanDx = 0;
  let meanDy = 0;
  for (let i = 0; i < n; i++) {
    meanSx += srcPts[i].x;
    meanSy += srcPts[i].y;
    meanDx += dstPts[i].x;
    meanDy += dstPts[i].y;
  }
  meanSx /= n;
  meanSy /= n;
  meanDx /= n;
  meanDy /= n;

  let denom = 0;
  let a = 0; // sum (sx*dx + sy*dy)
  let b = 0; // sum (sx*dy - sy*dx)
  for (let i = 0; i < n; i++) {
    const sx = srcPts[i].x - meanSx;
    const sy = srcPts[i].y - meanSy;
    const dx = dstPts[i].x - meanDx;
    const dy = dstPts[i].y - meanDy;
    denom += sx * sx + sy * sy;
    a += sx * dx + sy * dy;
    b += sx * dy - sy * dx;
  }

  if (denom < 16) return null; // Anchor points too close / degenerate

  const sCos = a / denom;
  const sSin = b / denom;
  const scale = Math.hypot(sCos, sSin);
  if (!Number.isFinite(scale) || scale < 0.08 || scale > 12) return null;

  const rotRad = Math.atan2(sSin, sCos);
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const tx = meanDx - scale * (cos * meanSx - sin * meanSy);
  const ty = meanDy - scale * (sin * meanSx + cos * meanSy);

  const transform: PhotoOverlayTransform = { tx, ty, scale, rotRad, opacity, flipX };

  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const mapped = applyPhotoOverlayTransform(pairs[i].photo, transform, canvasW);
    const err = Math.hypot(mapped.x - pairs[i].ceph.x, mapped.y - pairs[i].ceph.y);
    sumSq += err * err;
  }
  const rmsPx = Math.sqrt(sumSq / n);

  return {
    transform,
    rmsPx,
    matchedCount: n,
    anchorIds: pairs.map((p) => p.id),
  };
}

/** Priority order of shared soft-tissue landmarks used for automatic Photo-to-Ceph alignment */
export const PHOTO_ALIGN_CANDIDATE_IDS: ReadonlyArray<string> = [
  'Pn',
  "Pog'",
  'G',
  'Sn',
  'Cm',
  'UL',
  'Sto',
  'LL',
  'Si',
  "Me'",
  'C',
];

/** Anatomical superior-to-inferior ordering of soft-tissue profile landmarks (smaller = higher on upright head) */
const SOFT_TISSUE_VERTICAL_ORDER: Record<string, number> = {
  Tr: 0,
  G: 1,
  "N'": 2,
  Pn: 3,
  Cm: 4,
  Sn: 5,
  "A'": 6,
  UL: 7,
  Sto: 8,
  LL: 9,
  Si: 10,
  "Pog'": 11,
  "Me'": 12,
  C: 13,
};

const MAX_UPRIGHT_ROT_RAD = (42 * Math.PI) / 180;

/**
 * Filters out any single landmark whose vertical anatomical order is blatantly inverted
 * relative to the majority of plotted anchors (e.g. accidental placement of Glabella below Nose Tip).
 */
function filterVerticallyInvertedOutliers(
  pairs: RegistrationPair[],
  canvasW: number
): {
  cleanPairs: RegistrationPair[];
  excludedIds: string[];
} {
  if (pairs.length < 3) {
    return { cleanPairs: pairs, excludedIds: [] };
  }
  let working = [...pairs];
  const excludedIds: string[] = [];

  while (working.length >= 3) {
    const violations = new Map<string, number>();
    for (let i = 0; i < working.length; i++) {
      for (let j = i + 1; j < working.length; j++) {
        const a = working[i];
        const b = working[j];
        const ordA = SOFT_TISSUE_VERTICAL_ORDER[a.id];
        const ordB = SOFT_TISSUE_VERTICAL_ORDER[b.id];
        if (ordA === undefined || ordB === undefined || ordA === ordB) continue;
        const expectedSign = ordB > ordA ? 1 : -1; // positive means B should be below A (larger y)
        const dyCeph = b.ceph.y - a.ceph.y;
        const dyPhoto = b.photo.y - a.photo.y;
        const cephInverted = dyCeph * expectedSign < -14;
        const photoInverted = dyPhoto * expectedSign < -14;
        if (cephInverted || photoInverted) {
          violations.set(a.id, (violations.get(a.id) ?? 0) + 1);
          violations.set(b.id, (violations.get(b.id) ?? 0) + 1);
        }
      }
    }
    if (violations.size === 0) break;

    let maxCount = 0;
    for (const count of violations.values()) {
      if (count > maxCount) maxCount = count;
    }
    const tiedOffenders = Array.from(violations.entries())
      .filter(([, count]) => count === maxCount)
      .map(([id]) => id);

    let worstId = tiedOffenders[0] ?? '';
    if (tiedOffenders.length > 1) {
      // Tie-break by choosing which removal produces the cleanest, most upright remaining registration
      let bestCost = Infinity;
      for (const candidateDropId of tiedOffenders) {
        const remaining = working.filter((p) => p.id !== candidateDropId);
        const rNormal = computeMultiPointRegistration(remaining, {
          opacity: 0.5,
          flipX: false,
          canvasW,
        });
        const rFlip = computeMultiPointRegistration(remaining, {
          opacity: 0.5,
          flipX: true,
          canvasW,
        });
        const evalFit = (fit: MultiPointRegistrationResult | null): number => {
          if (!fit) return 1e6;
          const rotDeg = (Math.abs(fit.transform.rotRad) * 180) / Math.PI;
          const scalePenalty = Math.abs(Math.log(Math.max(0.1, fit.transform.scale))) * 40;
          return rotDeg * 3 + fit.rmsPx * 2 + scalePenalty;
        };
        // Slight preference to retain primary clinical anchors (Pn, Pog') when scores are indistinguishable
        const primaryRetentionPenalty =
          candidateDropId === 'Pn' || candidateDropId === "Pog'" ? 8 : 0;
        const cost = Math.min(evalFit(rNormal), evalFit(rFlip)) + primaryRetentionPenalty;
        if (cost < bestCost) {
          bestCost = cost;
          worstId = candidateDropId;
        }
      }
    }
    if (!worstId) break;
    working = working.filter((p) => p.id !== worstId);
    excludedIds.push(worstId);
  }

  return { cleanPairs: working, excludedIds };
}

/**
 * Safe upright (0° rotation) scale + translation registration fallback used only if
 * a 2-point pair would otherwise spin the photograph upside down (e.g., vertically swapped anchors).
 */
function computeUprightFallbackRegistration(
  pairs: ReadonlyArray<RegistrationPair>,
  opts: { opacity: number; flipX: boolean; canvasW: number }
): MultiPointRegistrationResult | null {
  if (pairs.length < 2) return null;
  const srcPts = pairs.map((p) => ({
    x: opts.flipX ? opts.canvasW - p.photo.x : p.photo.x,
    y: p.photo.y,
  }));
  const dstPts = pairs.map((p) => ({ x: p.ceph.x, y: p.ceph.y }));
  const n = pairs.length;

  let meanSx = 0;
  let meanSy = 0;
  let meanDx = 0;
  let meanDy = 0;
  for (let i = 0; i < n; i++) {
    meanSx += srcPts[i].x;
    meanSy += srcPts[i].y;
    meanDx += dstPts[i].x;
    meanDy += dstPts[i].y;
  }
  meanSx /= n;
  meanSy /= n;
  meanDx /= n;
  meanDy /= n;

  let srcSpread = 0;
  let dstSpread = 0;
  for (let i = 0; i < n; i++) {
    srcSpread += Math.hypot(srcPts[i].x - meanSx, srcPts[i].y - meanSy);
    dstSpread += Math.hypot(dstPts[i].x - meanDx, dstPts[i].y - meanDy);
  }
  const scale =
    srcSpread > 8 ? Math.max(0.25, Math.min(4.0, dstSpread / srcSpread)) : 1;
  const tx = meanDx - scale * meanSx;
  const ty = meanDy - scale * meanSy;
  const transform: PhotoOverlayTransform = {
    tx,
    ty,
    scale,
    rotRad: 0,
    opacity: opts.opacity,
    flipX: opts.flipX,
  };

  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const mapped = applyPhotoOverlayTransform(pairs[i].photo, transform, opts.canvasW);
    const err = Math.hypot(mapped.x - pairs[i].ceph.x, mapped.y - pairs[i].ceph.y);
    sumSq += err * err;
  }

  return {
    transform,
    rmsPx: Math.sqrt(sumSq / n),
    matchedCount: n,
    anchorIds: pairs.map((p) => p.id),
  };
}

/**
 * Automatically finds all shared soft-tissue landmarks plotted on BOTH Ceph (`landmarks`)
 * and Photo (`photoLandmarks`), filters blatantly inverted outliers, tests both normal
 * and horizontally mirrored (`flipX`) orientations, enforces upright head orientation
 * (never flipping a portrait upside down), and returns the optimal least-squares registration.
 */
export function autoRegisterPhotoToCeph(
  cephLandmarks: Record<string, Point2D | undefined>,
  photoLandmarks: Record<string, Point2D | undefined>,
  opts?: { opacity?: number; canvasW?: number; forceFlipX?: boolean }
): (MultiPointRegistrationResult & {
  autoFlipped: boolean;
  warning?: string;
  excludedOutlierIds?: string[];
}) | null {
  const rawPairs: RegistrationPair[] = [];
  for (const id of PHOTO_ALIGN_CANDIDATE_IDS) {
    const c = cephLandmarks[id];
    const p = photoLandmarks[id];
    if (c && p) {
      rawPairs.push({ id, photo: p, ceph: c });
    }
  }
  if (rawPairs.length < 2) return null;

  const opacity = opts?.opacity ?? 0.52;
  const canvasW = opts?.canvasW ?? 900;

  const { cleanPairs: pairs, excludedIds } = filterVerticallyInvertedOutliers(rawPairs, canvasW);
  const outlierWarning =
    excludedIds.length > 0
      ? `Ignored misordered anchor (${excludedIds.join(', ')}) to keep photo upright`
      : undefined;

  const cephFacing = detectFacingDirection(cephLandmarks);
  const photoFacing = detectFacingDirection(photoLandmarks);
  const facingMismatch = cephFacing !== photoFacing;

  if (typeof opts?.forceFlipX === 'boolean') {
    const res = computeMultiPointRegistration(pairs, {
      opacity,
      flipX: opts.forceFlipX,
      canvasW,
    });
    if (res && Math.abs(res.transform.rotRad) <= MAX_UPRIGHT_ROT_RAD) {
      return {
        ...res,
        autoFlipped: opts.forceFlipX,
        warning: outlierWarning,
        excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
      };
    }
    const safeFallback = computeUprightFallbackRegistration(pairs, {
      opacity,
      flipX: opts.forceFlipX,
      canvasW,
    });
    return safeFallback
      ? {
          ...safeFallback,
          autoFlipped: opts.forceFlipX,
          warning: "Check anchor order (e.g. G above Pn above Pog') — kept upright",
          excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
        }
      : null;
  }

  const normal = computeMultiPointRegistration(pairs, {
    opacity,
    flipX: false,
    canvasW,
  });
  const flipped = computeMultiPointRegistration(pairs, {
    opacity,
    flipX: true,
    canvasW,
  });

  if (!normal && !flipped) return null;

  const normalUpright = Boolean(
    normal && Math.abs(normal.transform.rotRad) <= MAX_UPRIGHT_ROT_RAD
  );
  const flippedUpright = Boolean(
    flipped && Math.abs(flipped.transform.rotRad) <= MAX_UPRIGHT_ROT_RAD
  );

  // 1. If only one orientation keeps the patient upright, always choose it!
  if (flippedUpright && !normalUpright && flipped) {
    return {
      ...flipped,
      autoFlipped: true,
      warning: outlierWarning,
      excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
    };
  }
  if (normalUpright && !flippedUpright && normal) {
    return {
      ...normal,
      autoFlipped: false,
      warning: outlierWarning,
      excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
    };
  }

  // 2. Both orientations are upright -> use facing direction & multi-point RMS
  if (normalUpright && flippedUpright && normal && flipped) {
    if (facingMismatch) {
      return {
        ...flipped,
        autoFlipped: true,
        warning: outlierWarning,
        excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
      };
    }
    if (pairs.length >= 3 && flipped.rmsPx + 1.5 < normal.rmsPx) {
      return {
        ...flipped,
        autoFlipped: true,
        warning: outlierWarning,
        excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
      };
    }
    return {
      ...normal,
      autoFlipped: false,
      warning: outlierWarning,
      excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
    };
  }

  // 3. Neither candidate is upright (e.g., only 2 anchors & vertically swapped!) -> safe upright fallback
  const fallback = computeUprightFallbackRegistration(pairs, {
    opacity,
    flipX: facingMismatch,
    canvasW,
  });
  return fallback
    ? {
        ...fallback,
        autoFlipped: facingMismatch,
        warning: "Check anchor order (Pn nose tip above Pog' chin) — kept upright",
        excludedOutlierIds: excludedIds.length > 0 ? excludedIds : undefined,
      }
    : null;
}

export function applyPhotoOverlayTransform(
  pt: Point2D,
  t: PhotoOverlayTransform,
  canvasW = 900
): Point2D {
  const px = t.flipX ? canvasW - pt.x : pt.x;
  const cos = Math.cos(t.rotRad);
  const sin = Math.sin(t.rotRad);
  return {
    x: t.tx + t.scale * (cos * px - sin * pt.y),
    y: t.ty + t.scale * (sin * px + cos * pt.y),
  };
}

export function invertPhotoOverlayTransform(
  worldPt: Point2D,
  t: PhotoOverlayTransform,
  canvasW = 900
): Point2D {
  const safeScale = Math.abs(t.scale) < 1e-6 ? 1 : t.scale;
  const dx = (worldPt.x - t.tx) / safeScale;
  const dy = (worldPt.y - t.ty) / safeScale;
  const cos = Math.cos(-t.rotRad);
  const sin = Math.sin(-t.rotRad);
  const ux = cos * dx - sin * dy;
  const uy = sin * dx + cos * dy;
  return {
    x: t.flipX ? canvasW - ux : ux,
    y: uy,
  };
}

// =========================================================================
// CLINICAL DIAGNOSTIC SUMMARY GENERATOR
// =========================================================================

export function generateClinicalSummary(
  cephValues: Record<string, number | null>,
  photoValues: Record<string, number | null>,
  packId: NormPackId,
  calibrated: boolean
): string[] {
  const findings: string[] = [];
  const allParams = [...CEPH_SECTIONS.flatMap((s) => s.rows), ...PHOTO_SECTION.rows];
  const byKey = Object.fromEntries(allParams.map((p) => [p.key, p]));

  const ev = (k: string, source: Record<string, number | null> = cephValues) =>
    byKey[k] ? evaluateMeasurement(byKey[k], source[k], packId, calibrated) : null;

  // 1. Sagittal skeletal pattern
  const anb = ev('ANB');
  const sna = ev('SNA');
  const snb = ev('SNB');
  const wits = ev('Wits');
  if (anb && anb.value !== null) {
    const classTxt =
      anb.status === 'high'
        ? 'Skeletal Class II pattern'
        : anb.status === 'borderline_high'
        ? 'Borderline Skeletal Class II tendency'
        : anb.status === 'low'
        ? 'Skeletal Class III pattern'
        : anb.status === 'borderline_low'
        ? 'Borderline Skeletal Class III tendency'
        : 'Skeletal Class I sagittal relationship';
    const parts = [`ANB ${anb.value.toFixed(1)}°`];
    if (sna?.value !== null && sna?.value !== undefined) parts.push(`SNA ${sna.value.toFixed(1)}°`);
    if (snb?.value !== null && snb?.value !== undefined) parts.push(`SNB ${snb.value.toFixed(1)}°`);
    if (wits?.value !== null && wits?.value !== undefined) parts.push(`Wits ${wits.value.toFixed(1)} mm`);
    findings.push(`${classTxt} (${parts.join(', ')}).`);
  }

  // 2. Vertical growth pattern (reconciled across FMA, SN-GoGn, and Jarabak so summary & table never contradict)
  const fma = ev('FMA');
  const sngogn = ev('SNGoGn');
  const sngome = ev('SNGoMe');
  const jarabak = ev('Jarabak');
  if (fma?.value !== null || sngogn?.value !== null || jarabak?.value !== null) {
    const isHigh = (s?: MeasurementStatus) => s === 'high';
    const isBorderHigh = (s?: MeasurementStatus) => s === 'borderline_high';
    const isLow = (s?: MeasurementStatus) => s === 'low';
    const isBorderLow = (s?: MeasurementStatus) => s === 'borderline_low';

    let vertTxt = 'Normodivergent vertical skeletal pattern';
    if (isHigh(fma?.status) || isHigh(sngogn?.status)) {
      vertTxt = 'Hyperdivergent (vertical) growth tendency';
    } else if (isLow(fma?.status) || isLow(sngogn?.status)) {
      vertTxt = 'Hypodivergent (horizontal) growth tendency';
    } else if (isBorderHigh(fma?.status) || isBorderHigh(sngogn?.status)) {
      vertTxt = 'Normodivergent to borderline hyperdivergent vertical pattern';
    } else if (isBorderLow(fma?.status) || isBorderLow(sngogn?.status)) {
      vertTxt = 'Normodivergent to borderline hypodivergent vertical pattern';
    }

    // Reconcile Jarabak posterior/anterior height ratio explicitly when it diverges from FMA/SN-GoGn
    if (jarabak?.value !== null && jarabak?.value !== undefined) {
      if (isLow(jarabak.status) && !vertTxt.includes('Hyperdivergent')) {
        vertTxt += ' with reduced posterior-to-anterior face height ratio';
      } else if (isBorderLow(jarabak.status) && !vertTxt.includes('Hyperdivergent')) {
        vertTxt += ' with borderline-low Jarabak ratio';
      } else if (isHigh(jarabak.status) && !vertTxt.includes('Hypodivergent')) {
        vertTxt += ' with increased posterior-to-anterior face height ratio';
      } else if (isBorderHigh(jarabak.status) && !vertTxt.includes('Hypodivergent')) {
        vertTxt += ' with borderline-high Jarabak ratio';
      }
    }

    const parts: string[] = [];
    if (fma?.value !== null && fma?.value !== undefined) parts.push(`FMA ${fma.value.toFixed(1)}°`);
    if (sngogn?.value !== null && sngogn?.value !== undefined) parts.push(`SN–GoGn ${sngogn.value.toFixed(1)}°`);
    if (jarabak?.value !== null && jarabak?.value !== undefined) parts.push(`Jarabak ${jarabak.value.toFixed(1)}%`);
    findings.push(`${vertTxt} (${parts.join(', ')}).`);
  }

  // Symphysis landmark placement verification check when SN-GoMe and SN-GoGn diverge noticeably
  if (
    sngome?.value !== null &&
    sngome?.value !== undefined &&
    sngogn?.value !== null &&
    sngogn?.value !== undefined &&
    Math.abs(sngome.value - sngogn.value) > 3.5
  ) {
    findings.push(
      `Mandibular plane check: SN–GoMe (${sngome.value.toFixed(1)}°) and SN–GoGn (${sngogn.value.toFixed(1)}°) differ by ${Math.abs(
        sngome.value - sngogn.value
      ).toFixed(1)}° — verify Gn vs Me placement on the symphysis.`
    );
  }

  // 3. Incisor inclination
  const u1sn = ev('U1SN');
  const impa = ev('IMPA');
  const ii = ev('Interincisal');
  if (u1sn?.value !== null || impa?.value !== null) {
    const clauses: string[] = [];
    if (u1sn?.value !== null && u1sn?.value !== undefined) {
      const desc =
        u1sn.status === 'high'
          ? 'proclined upper incisors'
          : u1sn.status === 'borderline_high'
          ? 'mildly proclined upper incisors'
          : u1sn.status === 'low'
          ? 'retroclined upper incisors'
          : u1sn.status === 'borderline_low'
          ? 'mildly retroclined upper incisors'
          : 'well-inclined upper incisors';
      clauses.push(`${desc} (U1–SN ${u1sn.value.toFixed(1)}°)`);
    }
    if (impa?.value !== null && impa?.value !== undefined) {
      const desc =
        impa.status === 'high'
          ? 'proclined lower incisors'
          : impa.status === 'borderline_high'
          ? 'mildly proclined lower incisors'
          : impa.status === 'low'
          ? 'retroclined lower incisors'
          : impa.status === 'borderline_low'
          ? 'mildly retroclined lower incisors'
          : 'upright lower incisors';
      clauses.push(`${desc} (IMPA ${impa.value.toFixed(1)}°)`);
    }
    if (ii?.value !== null && ii?.value !== undefined) {
      clauses.push(`interincisal angle ${ii.value.toFixed(1)}°`);
    }
    findings.push(`Dental alignment shows ${clauses.join('; ')}.`);
  }

  // 4. Soft tissue balance
  const ule = ev('ULE');
  const lle = ev('LLE');
  const nla = ev('Nasolabial');
  if (ule?.value !== null || lle?.value !== null || nla?.value !== null) {
    const parts: string[] = [];
    if (ule?.value !== null && ule?.value !== undefined) {
      parts.push(`upper lip ${ule.value >= 0 ? '+' : ''}${ule.value.toFixed(1)} mm to E-line`);
    }
    if (lle?.value !== null && lle?.value !== undefined) {
      parts.push(`lower lip ${lle.value >= 0 ? '+' : ''}${lle.value.toFixed(1)} mm to E-line`);
    }
    if (nla?.value !== null && nla?.value !== undefined) {
      parts.push(`nasolabial angle ${nla.value.toFixed(1)}°`);
    }
    findings.push(`Soft-tissue profile: ${parts.join(', ')}.`);
  }

  // 5. Photographic thirds
  const tU = photoValues.thirdU;
  const tM = photoValues.thirdM;
  const tL = photoValues.thirdL;
  if (tU !== null && tU !== undefined && tM !== null && tM !== undefined && tL !== null && tL !== undefined) {
    findings.push(
      `Photographic facial thirds (Upper / Middle / Lower): ${tU.toFixed(0)}% / ${tM.toFixed(0)}% / ${tL.toFixed(0)}%.`
    );
  }

  if (findings.length === 0) {
    findings.push('Place core skeletal and dental landmarks on the cephalogram to generate an automated diagnostic impression.');
  }
  return findings;
}

// =========================================================================
// DETERMINISTIC CALIBRATED DEMO CEPH + PHOTO LANDMARKS
// =========================================================================

export function createDemoCephWorkspaceState(): CephWorkspaceState {
  // Anatomically aligned to demoCaseGenerator.ts cephCanvas & profileCanvas (900x660)
  // Scale: 100 px = 40 mm calibration bar (2.5 px/mm)
  return {
    landmarks: {
      Cal1: { x: 640, y: 120 },
      Cal2: { x: 640, y: 220 },
      S: { x: 365, y: 230 },
      N: { x: 498, y: 210 },
      Po: { x: 332, y: 255 },
      Or: { x: 476, y: 262 },
      A: { x: 506, y: 324 },
      B: { x: 488, y: 430 },
      Pog: { x: 498, y: 485 },
      Gn: { x: 494, y: 498 },
      Me: { x: 486, y: 504 },
      Go: { x: 368, y: 455 },
      ANS: { x: 516, y: 315 },
      PNS: { x: 430, y: 322 },
      Ar: { x: 356, y: 306 },
      Ba: { x: 318, y: 294 },
      Co: { x: 348, y: 265 },
      Aalv: { x: 509, y: 333 },
      U1i: { x: 526, y: 378 },
      U1a: { x: 492, y: 314 },
      U1L: { x: 522, y: 362 },
      L1i: { x: 514, y: 385 },
      L1a: { x: 484, y: 445 },
      OcA: { x: 519, y: 381 },
      OcP: { x: 432, y: 368 },
      G: { x: 515, y: 195 },
      Pn: { x: 568, y: 290 },
      Cm: { x: 545, y: 315 },
      Sn: { x: 526, y: 320 },
      "A'": { x: 536, y: 344 },
      UL: { x: 548, y: 368 },
      Sto: { x: 525, y: 384 },
      LL: { x: 542, y: 416 },
      Si: { x: 516, y: 452 },
      "Pog'": { x: 514, y: 492 },
      "Me'": { x: 472, y: 534 },
      C: { x: 415, y: 550 },
      "OR'": { x: 482, y: 245 },
    },
    // Independent Photo-Space landmarks (untransformed coordinates on profileCanvas)
    photoLandmarks: {
      Tr: { x: 492, y: 108 },
      G: { x: 515, y: 195 },
      "N'": { x: 524, y: 232 },
      Pn: { x: 568, y: 290 },
      Cm: { x: 545, y: 315 },
      Sn: { x: 526, y: 320 },
      UL: { x: 548, y: 368 },
      Sto: { x: 525, y: 384 },
      LL: { x: 542, y: 416 },
      Si: { x: 516, y: 452 },
      "Pog'": { x: 514, y: 492 },
      "Me'": { x: 472, y: 534 },
      C: { x: 415, y: 550 },
      En: { x: 492, y: 233 },
      Ex: { x: 468, y: 231 },
      Sa: { x: 344, y: 258 },
      Sba: { x: 340, y: 322 },
    },
    calibrationMm: 40,
    photoCalibrationMm: null,
    normPack: 'default',
    depthMode: 'quick',
    viewMode: 'ceph',
    photoTransform: { ...DEFAULT_PHOTO_TRANSFORM },
    traceLayers: { ...DEFAULT_TRACE_LAYERS },
    radiographFilter: 'original',
    tracingOnly: false,
    labelMode: 'abbr',
    caseNotes: '',
    vto: { ...DEFAULT_CEPH_VTO_PLAN },
  };
}
