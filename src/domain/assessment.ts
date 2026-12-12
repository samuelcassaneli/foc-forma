import { ageInYears, isPlausibleBirthDate } from './birthDate';
import type {
  AssessmentProtocol,
  BodyCompositionResult,
  Circumferences,
  PhysicalAssessment,
  Sex,
  Skinfolds,
} from '../types/domain';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Idade para as fórmulas da avaliação física (Pollock etc.): limitada a 12–100 anos, faixa em que
 * as equações fazem sentido. NÃO usar para exibir idade — para isso, `ageInYears` (idade real).
 */
export function calculateAge(birthDate: string, referenceDate?: string): number {
  return Math.max(12, Math.min(100, ageInYears(birthDate, referenceDate)));
}

/** "28 anos · Feminino" com a idade real; o que não foi informado aparece como "não informado". */
export function formatAgeSex(birthDate?: string, sex?: Sex, referenceDate?: string): string {
  // Data ausente ou implausível (ex.: hoje) não vira "0 anos": aparece como não informada
  const years =
    birthDate && isPlausibleBirthDate(birthDate, referenceDate) ? ageInYears(birthDate, referenceDate) : null;
  const age =
    years === null
      ? 'Nascimento não informado'
      : `${years} ${Math.abs(years) === 1 ? 'ano' : 'anos'}`;
  const sexLabel = sex === 'F' ? 'Feminino' : sex === 'M' ? 'Masculino' : 'Sexo não informado';
  return `${age} · ${sexLabel}`;
}

export function calculateBmi(weightKg: number, heightCm: number): {
  bmi: number;
  classification: string;
} {
  const heightM = heightCm / 100;
  if (heightM <= 0 || weightKg <= 0) {
    return { bmi: 0, classification: 'Dados incompletos' };
  }
  const bmi = round2(weightKg / (heightM * heightM));
  let classification = 'Peso adequado';
  if (bmi < 18.5) classification = 'Abaixo do peso';
  else if (bmi < 25) classification = 'Peso adequado';
  else if (bmi < 30) classification = 'Sobrepeso';
  else if (bmi < 35) classification = 'Obesidade grau I';
  else if (bmi < 40) classification = 'Obesidade grau II';
  else classification = 'Obesidade grau III';

  return { bmi, classification };
}

export function classifyBodyFat(bodyFatPercent: number, sex: Sex): string {
  if (sex === 'M') {
    if (bodyFatPercent < 6) return 'Essencial / Muito baixo';
    if (bodyFatPercent < 14) return 'Atlético';
    if (bodyFatPercent < 18) return 'Bom (Fitness)';
    if (bodyFatPercent < 25) return 'Moderado';
    return 'Elevado';
  }
  if (bodyFatPercent < 14) return 'Essencial / Muito baixo';
  if (bodyFatPercent < 21) return 'Atlético';
  if (bodyFatPercent < 25) return 'Bom (Fitness)';
  if (bodyFatPercent < 32) return 'Moderado';
  return 'Elevado';
}

export function calculateWaistHipRatio(
  waistCm?: number,
  hipCm?: number,
  sex?: Sex
): { ratio?: number; risk?: string } {
  if (!waistCm || !hipCm || waistCm <= 0 || hipCm <= 0) {
    return {};
  }
  const ratio = round2(waistCm / hipCm);
  let risk = 'Baixo';
  if (sex === 'M') {
    if (ratio >= 0.95) risk = 'Alto';
    else if (ratio >= 0.9) risk = 'Moderado';
  } else {
    if (ratio >= 0.85) risk = 'Alto';
    else if (ratio >= 0.8) risk = 'Moderado';
  }
  return { ratio, risk };
}

/**
 * Calcula composição corporal pelo protocolo Jackson & Pollock (3 ou 7 dobras)
 * com conversão para % de gordura pela equação de Siri: %G = (495 / D) - 450.
 */
export function calculateBodyComposition(params: {
  weightKg: number;
  heightCm: number;
  ageYears: number;
  sex: Sex;
  protocol: AssessmentProtocol;
  skinfolds: Skinfolds;
  circumferences?: Circumferences;
}): BodyCompositionResult {
  const { weightKg, heightCm, ageYears, sex, protocol, skinfolds, circumferences } = params;
  const { bmi, classification: bmiClassification } = calculateBmi(weightKg, heightCm);

  let sum = 0;
  let density = 1.05;

  if (protocol === 'pollock_3') {
    if (sex === 'M') {
      // Homens: peitoral + abdominal + coxa
      sum =
        (skinfolds.chestMm ?? 0) +
        (skinfolds.abdomenMm ?? 0) +
        (skinfolds.thighMm ?? 0);
      density =
        1.10938 -
        0.0008267 * sum +
        0.0000016 * sum * sum -
        0.0002574 * ageYears;
    } else {
      // Mulheres: tricipital + supra-ilíaca + coxa
      sum =
        (skinfolds.tricepsMm ?? 0) +
        (skinfolds.suprailiacMm ?? 0) +
        (skinfolds.thighMm ?? 0);
      density =
        1.0994921 -
        0.0009929 * sum +
        0.0000023 * sum * sum -
        0.0001392 * ageYears;
    }
  } else {
    // Jackson & Pollock 7 dobras
    sum =
      (skinfolds.chestMm ?? 0) +
      (skinfolds.midaxillaryMm ?? 0) +
      (skinfolds.tricepsMm ?? 0) +
      (skinfolds.subscapularMm ?? 0) +
      (skinfolds.abdomenMm ?? 0) +
      (skinfolds.suprailiacMm ?? 0) +
      (skinfolds.thighMm ?? 0);

    if (sex === 'M') {
      density =
        1.112 -
        0.00043499 * sum +
        0.00000055 * sum * sum -
        0.00028826 * ageYears;
    } else {
      density =
        1.097 -
        0.00046971 * sum +
        0.00000056 * sum * sum -
        0.00012828 * ageYears;
    }
  }

  // Equação de Siri com proteção contra valores fora da faixa fisiológica
  const rawBodyFat = sum > 0 ? 495 / density - 450 : 0;
  const bodyFatPercent = round2(Math.max(3, Math.min(60, rawBodyFat)));
  const fatMassKg = round2((weightKg * bodyFatPercent) / 100);
  const leanMassKg = round2(Math.max(0, weightKg - fatMassKg));
  const whr = calculateWaistHipRatio(
    circumferences?.waistCm,
    circumferences?.hipCm,
    sex
  );

  return {
    bmi,
    bmiClassification,
    bodyDensity: Math.round(density * 10000) / 10000,
    bodyFatPercent,
    bodyFatClassification: classifyBodyFat(bodyFatPercent, sex),
    fatMassKg,
    leanMassKg,
    waistHipRatio: whr.ratio,
    waistHipRisk: whr.risk,
    skinfoldSumMm: round2(sum),
  };
}

export interface AssessmentComparison {
  weightDeltaKg: number;
  bodyFatDeltaPercent: number;
  leanMassDeltaKg: number;
  fatMassDeltaKg: number;
  bmiDelta: number;
  waistDeltaCm?: number;
}

export function compareAssessments(
  current: PhysicalAssessment,
  previous?: PhysicalAssessment
): AssessmentComparison | null {
  if (!previous) return null;
  const waistDeltaCm =
    current.circumferences.waistCm !== undefined &&
    previous.circumferences.waistCm !== undefined
      ? round2(current.circumferences.waistCm - previous.circumferences.waistCm)
      : undefined;

  return {
    weightDeltaKg: round2(current.weightKg - previous.weightKg),
    bodyFatDeltaPercent: round2(
      current.composition.bodyFatPercent - previous.composition.bodyFatPercent
    ),
    leanMassDeltaKg: round2(
      current.composition.leanMassKg - previous.composition.leanMassKg
    ),
    fatMassDeltaKg: round2(
      current.composition.fatMassKg - previous.composition.fatMassKg
    ),
    bmiDelta: round2(current.composition.bmi - previous.composition.bmi),
    waistDeltaCm,
  };
}

export function getRequiredSkinfoldFields(
  protocol: AssessmentProtocol,
  sex: Sex
): Array<{ key: keyof Skinfolds; label: string }> {
  if (protocol === 'pollock_7') {
    return [
      { key: 'chestMm', label: 'Peitoral (mm)' },
      { key: 'midaxillaryMm', label: 'Axilar média (mm)' },
      { key: 'tricepsMm', label: 'Tricipital (mm)' },
      { key: 'subscapularMm', label: 'Subescapular (mm)' },
      { key: 'abdomenMm', label: 'Abdominal (mm)' },
      { key: 'suprailiacMm', label: 'Supra-ilíaca (mm)' },
      { key: 'thighMm', label: 'Coxa (mm)' },
    ];
  }
  if (sex === 'M') {
    return [
      { key: 'chestMm', label: 'Peitoral (mm)' },
      { key: 'abdomenMm', label: 'Abdominal (mm)' },
      { key: 'thighMm', label: 'Coxa (mm)' },
    ];
  }
  return [
    { key: 'tricepsMm', label: 'Tricipital (mm)' },
    { key: 'suprailiacMm', label: 'Supra-ilíaca (mm)' },
    { key: 'thighMm', label: 'Coxa (mm)' },
  ];
}
