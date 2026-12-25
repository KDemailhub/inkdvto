export interface PatientGoalCard {
  id: string;
  title: string;
  subtitle: string;
  tone: 'sky' | 'emerald' | 'amber';
}

export interface GoalDerivationInput {
  studioMode: 'occlusal' | 'profile' | 'freelab' | 'ceph';
  profileUpperLipMm?: number;
  profileLowerLipMm?: number;
  profileChinMm?: number;
  movedTeethCount?: number;
  extractedTeethCount?: number;
  totalIprMm?: number;
  cephUpperIncisorMm?: number;
  cephLowerIncisorMm?: number;
  cephChinMm?: number;
  freeLabMovedRegions?: number;
}

/**
 * Translates clinical orthodontic movements into 2–3 warm, plain-language
 * patient goal cards suitable for chairside presentation and take-home handouts
 * (zero clinical jargon like SNA/SNB/IMPA or tooth numbers).
 */
export function derivePlainLanguageGoalCards(
  input: GoalDerivationInput
): PatientGoalCard[] {
  const cards: PatientGoalCard[] = [];

  const uLip = Number(input.profileUpperLipMm ?? 0);
  const lLip = Number(input.profileLowerLipMm ?? 0);
  const chin = Number(input.profileChinMm ?? 0) + Number(input.cephChinMm ?? 0);
  const movedTeeth = Math.max(0, Math.round(Number(input.movedTeethCount ?? 0)));
  const extracted = Math.max(0, Math.round(Number(input.extractedTeethCount ?? 0)));
  const ipr = Math.max(0, Number(input.totalIprMm ?? 0));
  const cephU = Number(input.cephUpperIncisorMm ?? 0);
  const cephL = Number(input.cephLowerIncisorMm ?? 0);
  const labMoved = Math.max(0, Math.round(Number(input.freeLabMovedRegions ?? 0)));

  if (uLip < -0.6 || lLip < -0.6 || cephU < -0.8 || cephL < -0.8) {
    cards.push({
      id: 'lip_balance',
      title: 'Reduce lip fullness',
      subtitle: 'Gently ease lip prominence for a softer, more relaxed side profile.',
      tone: 'sky',
    });
  } else if (uLip > 0.6 || lLip > 0.6 || cephU > 0.8) {
    cards.push({
      id: 'lip_support',
      title: 'Enhance smile support',
      subtitle: 'Support fuller, balanced lip contour as teeth align.',
      tone: 'sky',
    });
  }

  if (Math.abs(chin) >= 0.8) {
    cards.push({
      id: 'chin_balance',
      title: 'Improve chin balance',
      subtitle:
        chin > 0
          ? 'Bring the lower profile into stronger harmony with the nose and lips.'
          : 'Soften lower jaw prominence for balanced facial proportions.',
      tone: 'emerald',
    });
  }

  if (movedTeeth > 0 || extracted > 0 || ipr > 0.2) {
    cards.push({
      id: 'align_teeth',
      title: 'Align crowded front teeth',
      subtitle:
        extracted > 0
          ? 'Create comfortable arch space to straighten crowding smoothly.'
          : ipr > 0.2
          ? 'Gently polish enamel contacts to guide teeth into an even arch.'
          : 'Smooth out rotations and spacing for a clean, symmetrical smile.',
      tone: 'amber',
    });
  } else if (labMoved > 0) {
    cards.push({
      id: 'custom_refinement',
      title: 'Targeted smile refinement',
      subtitle: 'Visualizing focused adjustments tailored to your treatment goals.',
      tone: 'amber',
    });
  }

  // Always guarantee 2–3 clear, encouraging cards even before adjustments are made
  const fallbacks: PatientGoalCard[] = [
    {
      id: 'default_align',
      title: 'Align crowded front teeth',
      subtitle: 'Guide teeth smoothly into a balanced, easy-to-clean arch form.',
      tone: 'sky',
    },
    {
      id: 'default_profile',
      title: 'Harmonize smile & profile',
      subtitle: 'Balance lip posture and facial proportions naturally.',
      tone: 'emerald',
    },
    {
      id: 'default_bite',
      title: 'Build a comfortable bite',
      subtitle: 'Create even tooth contact for long-term stability and comfort.',
      tone: 'amber',
    },
  ];

  for (const fb of fallbacks) {
    if (cards.length >= 3) break;
    if (!cards.some((c) => c.title.toLowerCase() === fb.title.toLowerCase())) {
      cards.push(fb);
    }
  }

  return cards.slice(0, 3);
}
