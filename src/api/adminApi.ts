import { apiFetch, ms1GraphqlClient } from '../api/client';
import { config } from '../config/env';

// Reportes e IA types
export interface ReporteGenerativoPayload {
  reporteId: string;
  consultaSqlEjecutada: string;
  columnas: string[];
  filasJson: string;
  tipoGraficoSugerido: string;
  urlDescargaExcel: string;
  urlDescargaPdf: string;
  titulo: string;
}

export interface AgenteInteraccionResponse {
  interaccionId: string;
  fechaEjecucion: string;
  instruccionOriginal: string;
  respuestaNaturalAgente: string;
  toolsMcpInvocadas: string[];
  accionCrudEjecutada?: string | null;
  notificacionN8nEnviada: boolean;
  reporteGenerado?: ReporteGenerativoPayload | null;
}

const EJECUTAR_AGENTE_ERP_MUTATION = `
  mutation EjecutarAgenteErp($instruccion: String!, $modoAutonomoMonitoreo: Boolean) {
    ejecutarAgenteErp(instruccion: $instruccion, modoAutonomoMonitoreo: $modoAutonomoMonitoreo) {
      interaccionId
      fechaEjecucion
      instruccionOriginal
      respuestaNaturalAgente
      toolsMcpInvocadas
      accionCrudEjecutada
      notificacionN8nEnviada
      reporteGenerado {
        reporteId
        consultaSqlEjecutada
        columnas
        filasJson
        tipoGraficoSugerido
        urlDescargaExcel
        urlDescargaPdf
        titulo
      }
    }
  }
`;

export async function ejecutarAgenteErp(
  instruccion: string,
  modoAutonomoMonitoreo = false
): Promise<AgenteInteraccionResponse> {
  const result = await ms1GraphqlClient<{ ejecutarAgenteErp: AgenteInteraccionResponse }>(
    EJECUTAR_AGENTE_ERP_MUTATION,
    { instruccion, modoAutonomoMonitoreo }
  );
  return result.ejecutarAgenteErp;
}

// Citas MS3 types
export interface CitaItem {
  id: string;
  pacienteId: string;
  odontologoId: string;
  motivo: string;
  estado:
    | 'RESERVADA'
    | 'EN_ATENCION'
    | 'COMPLETADA'
    | 'CANCELADA'
    | 'REPROGRAMADA'
    | 'NO_ASISTIO';
  fechaHora: string;
  probabilidadNoShow?: number | null;
  nivelRiesgo?: 'BAJO' | 'MEDIO' | 'ALTO' | null;
  accionRecomendada?: string | null;
  featuresImputadas?: string[];
  datosEntrenamientoSinteticos?: boolean;
}

export interface CitasResponse {
  success: boolean;
  data: {
    citas: CitaItem[];
    total: number;
    mlDisponible: boolean;
  };
  citas?: CitaItem[];
  total?: number;
  timestamp: string;
}

export async function fetchCitas(): Promise<{ citas: CitaItem[]; total: number; mlDisponible: boolean }> {
  const res = await apiFetch<CitasResponse>(config.endpoints.ms3Citas);
  return {
    citas: res.data?.citas || res.citas || [],
    total: res.data?.total || res.total || 0,
    mlDisponible: res.data?.mlDisponible ?? false,
  };
}
