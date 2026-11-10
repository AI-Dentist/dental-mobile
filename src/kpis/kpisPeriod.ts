/**
 * Period validation and helpers for Executive KPIs (S4, America/La_Paz)
 * S4: Inclusive period. Start <= end, max 366 days.
 */

export interface PeriodValidationResult {
  valid: boolean;
  error?: string;
  fechaInicioIso?: string;
  fechaFinIso?: string;
}

export function getDefaultKpiPeriod(): { desde: string; hasta: string } {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const desde = `${yyyy}-${mm}-01`;
  const lastDay = new Date(yyyy, today.getMonth() + 1, 0).getDate();
  const hasta = `${yyyy}-${mm}-${String(lastDay).padStart(2, '0')}`;
  return { desde, hasta };
}

export function validateKpiPeriod(desde: string, hasta: string): PeriodValidationResult {
  const trimmedDesde = desde.trim();
  const trimmedHasta = hasta.trim();

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(trimmedDesde) || !dateRegex.test(trimmedHasta)) {
    return {
      valid: false,
      error: 'Formato de fecha inválido. Utilice el formato YYYY-MM-DD.',
    };
  }

  const d1 = new Date(`${trimmedDesde}T00:00:00`);
  const d2 = new Date(`${trimmedHasta}T00:00:00`);

  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) {
    return {
      valid: false,
      error: 'Fecha calendario inválida.',
    };
  }

  if (d1.getTime() > d2.getTime()) {
    return {
      valid: false,
      error: 'La fecha de inicio no puede ser posterior a la fecha de fin.',
    };
  }

  const diffMillis = d2.getTime() - d1.getTime();
  const diffDays = Math.round(diffMillis / (1000 * 60 * 60 * 24)) + 1;

  if (diffDays > 366) {
    return {
      valid: false,
      error: 'El período no puede exceder 366 días (máximo 1 año calendario).',
    };
  }

  return {
    valid: true,
    fechaInicioIso: `${trimmedDesde}T00:00:00`,
    fechaFinIso: `${trimmedHasta}T23:59:59`,
  };
}
