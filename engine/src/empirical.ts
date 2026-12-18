export interface ObservedAttackSample {
  characterDamage: number;
  petDamage: number;
  isCrit: boolean;
  isDoubleDamage: boolean;
  isDoubleHit: boolean;
  packSize: number;
}

export interface EmpiricalComparison {
  sampleCount: number;
  predictedEdps: number;
  observedEdps: number;
  deltaPct: number;
  observedCritPct: number;
  observedPetSharePct: number;
  avgPackSize: number;
  flagged: boolean;
}

/**
 * Compares predicted eDPS against a real window of /api/combat/tick attacks.
 */
export function evaluateEmpiricalWindow(
  predictedEdps: number,
  samples: ObservedAttackSample[],
  attackSpeed = 1
): EmpiricalComparison {
  if (!samples.length) {
    return {
      sampleCount: 0,
      predictedEdps,
      observedEdps: 0,
      deltaPct: 0,
      observedCritPct: 0,
      observedPetSharePct: 0,
      avgPackSize: 1,
      flagged: false,
    };
  }

  let totalPlayer = 0;
  let totalPet = 0;
  let crits = 0;
  let packSum = 0;

  for (const s of samples) {
    totalPlayer += s.characterDamage;
    totalPet += s.petDamage;
    if (s.isCrit) crits++;
    packSum += Math.max(1, s.packSize);
  }

  const total = totalPlayer + totalPet;
  const observedEdps = (total / samples.length) * Math.max(0.1, attackSpeed);
  const deltaPct = predictedEdps > 0 ? ((observedEdps - predictedEdps) / predictedEdps) * 100 : 0;

  return {
    sampleCount: samples.length,
    predictedEdps,
    observedEdps,
    deltaPct,
    observedCritPct: (crits / samples.length) * 100,
    observedPetSharePct: total > 0 ? (totalPet / total) * 100 : 0,
    avgPackSize: packSum / samples.length,
    flagged: Math.abs(deltaPct) > 15 && samples.length >= 25,
  };
}
