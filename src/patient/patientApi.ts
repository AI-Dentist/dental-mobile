import { apiFetch, ms1GraphqlClient } from '../api/client';
import { config } from '../config/env';

export interface PerfilPaciente {
  id: string;
  ciNit: string;
  nombres: string;
  apellidos: string;
}

export interface CuotaPaciente {
  id: string;
  numeroCuota: number;
  montoCuotaBs: number | string;
  fechaVencimiento?: string;
  estado: 'PENDIENTE' | 'PAGADA' | 'VENCIDA' | 'ANULADA';
  fechaPago?: string | null;
}

export interface PagoPaciente {
  id: string;
  numeroRecibo: string;
  concepto?: string;
  montoTotalBs: number | string;
  fechaEmision?: string;
}

export interface QrPago {
  id: string;
  cuotaId: string;
  pagofacilTransactionId: string;
  qrImagenBase64: string;
  montoBs: number | string;
  estado: string;
  fechaExpiracion?: string | null;
}

export interface CitaPaciente {
  id: string;
  pacienteId?: string;
  odontologoId?: string;
  consultorioId?: string;
  estado: string;
  fechaHora: string;
  motivo?: string;
  probabilidadNoShow?: number | null;
  nivelRiesgo?: string | null;
}

export interface HorarioDisponible {
  id: string;
  odontologoId: string;
  consultorioId: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  disponible: boolean;
  especialidad?: string;
}

/* ---------------------------- MS1 (GraphQL) ---------------------------- */

export async function fetchMiPerfil(): Promise<PerfilPaciente> {
  const data = await ms1GraphqlClient<{ miPerfilPaciente: PerfilPaciente }>(
    'query { miPerfilPaciente { id ciNit nombres apellidos } }'
  );
  return data.miPerfilPaciente;
}

export async function fetchMisCuotas(): Promise<CuotaPaciente[]> {
  const data = await ms1GraphqlClient<{ misCuotas: CuotaPaciente[] }>(
    'query { misCuotas { id numeroCuota montoCuotaBs fechaVencimiento estado fechaPago } }'
  );
  return data.misCuotas;
}

export async function fetchMisPagos(): Promise<PagoPaciente[]> {
  const data = await ms1GraphqlClient<{ misPagos: PagoPaciente[] }>(
    'query { misPagos { id numeroRecibo concepto montoTotalBs fechaEmision } }'
  );
  return data.misPagos;
}

export async function generarQrCuota(
  cuotaId: string,
  ciNit: string,
  razonSocial: string
): Promise<QrPago> {
  const data = await ms1GraphqlClient<{ generarQrPagoFacil: QrPago }>(
    `mutation($cuotaId: UUID!, $ci: String!, $rs: String!) {
      generarQrPagoFacil(cuotaId: $cuotaId, ciNitCliente: $ci, razonSocialCliente: $rs) {
        id cuotaId pagofacilTransactionId qrImagenBase64 montoBs estado fechaExpiracion
      }
    }`,
    { cuotaId, ci: ciNit, rs: razonSocial }
  );
  return data.generarQrPagoFacil;
}

export async function verificarPagoQr(pagofacilTransactionId: string): Promise<PagoPaciente | null> {
  const data = await ms1GraphqlClient<{ verificarPagoQrPagoFacil: PagoPaciente | null }>(
    `mutation($id: String!) {
      verificarPagoQrPagoFacil(pagofacilTransactionId: $id) { id numeroRecibo montoTotalBs }
    }`,
    { id: pagofacilTransactionId }
  );
  return data.verificarPagoQrPagoFacil;
}

/* ---------------------------- MS3 (REST) ---------------------------- */

function unwrapList<T>(res: any, key: string): T[] {
  return (res?.data?.[key] ?? res?.[key] ?? []) as T[];
}

/** MS3 serializes snake_case; the app uses camelCase. Accepts both shapes. */
export function normalizeCita(raw: any): CitaPaciente {
  return {
    ...raw,
    id: raw.id,
    pacienteId: raw.pacienteId ?? raw.paciente_id,
    odontologoId: raw.odontologoId ?? raw.odontologo_id,
    consultorioId: raw.consultorioId ?? raw.consultorio_id,
    fechaHora: raw.fechaHora ?? raw.fecha_hora,
    estado: raw.estado,
  };
}

function normalizeHorario(raw: any): HorarioDisponible {
  return {
    ...raw,
    odontologoId: raw.odontologoId ?? raw.odontologo_id,
    consultorioId: raw.consultorioId ?? raw.consultorio_id,
    horaInicio: raw.horaInicio ?? raw.hora_inicio,
    horaFin: raw.horaFin ?? raw.hora_fin,
  };
}

export async function fetchMisCitas(): Promise<CitaPaciente[]> {
  const res = await apiFetch(`${config.endpoints.ms3Base}/mis-citas`);
  return unwrapList<any>(res, 'citas').map(normalizeCita);
}

export async function fetchHorarios(): Promise<HorarioDisponible[]> {
  const res = await apiFetch(`${config.endpoints.ms3Base}/horarios`);
  return unwrapList<any>(res, 'horarios').map(normalizeHorario).filter((h) => h.disponible !== false);
}

/** Generates a fresh Idempotency-Key per user intent (one tap = one key). */
export function newIdempotencyKey(): string {
  const rnd = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `mob-${Date.now().toString(16)}-${rnd()}-${rnd()}`;
}

export async function agendarCita(
  horario: HorarioDisponible,
  idempotencyKey: string
): Promise<CitaPaciente> {
  const res = await apiFetch(`${config.endpoints.ms3Base}/citas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    // paciente_id is derived server-side from the verified JWT claim.
    body: JSON.stringify({
      odontologo_id: horario.odontologoId,
      consultorio_id: horario.consultorioId,
      fecha_hora: `${horario.fecha} ${horario.horaInicio}:00`,
    }),
  });
  return normalizeCita(res?.data ?? res);
}

export async function cancelarCita(citaId: string): Promise<CitaPaciente> {
  const res = await apiFetch(`${config.endpoints.ms3Base}/citas/${encodeURIComponent(citaId)}/cancelar`, {
    method: 'PATCH',
  });
  return normalizeCita(res?.data ?? res);
}
