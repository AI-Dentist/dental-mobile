import { apiFetch, ms1GraphqlClient } from '../api/client';
import { config } from '../config/env';
import { normalizeCita } from '../patient/patientApi';

export interface HallazgoRadiografia {
  clase?: string;
  label?: string;
  confianza?: number;
  confidence?: number;
  [key: string]: any;
}

/**
 * Sends a captured radiograph to MS2 (YOLO11 ONNX) through the gateway. ADMIN with a verified JWT is
 * allowed to analyze without persisting any study (stateless inference).
 */
export async function analizarRadiografia(uri: string, mimeType = 'image/jpeg'): Promise<any> {
  const form = new FormData();
  form.append('archivo', { uri, name: 'radiografia.jpg', type: mimeType } as any);
  return apiFetch(config.endpoints.ms2AnalizarImagen, { method: 'POST', body: form as any });
}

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
  filasTruncadas?: boolean | null;
  filas?: any[] | null;
}

export interface ColumnaReporte {
  clave: string;
  etiqueta: string;
  tipo: 'TEXTO' | 'NUMERO' | 'MONEDA_BS' | 'FECHA' | 'FECHA_HORA' | 'BOOLEANO' | string;
}

export interface EntidadReporte {
  clave: string;
  nombre: string;
  origen: string;
  columnas: ColumnaReporte[];
  filtrosEstado: string[];
  filtroFecha: boolean;
}

export interface ReporteManualInput {
  entidad: string;
  columnas: string[];
  fechaInicio?: string | null;
  fechaFin?: string | null;
  estado?: string | null;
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

const LISTAR_ENTIDADES_REPORTE_QUERY = `
  query ListarEntidadesReporte {
    listarEntidadesReporte {
      clave
      nombre
      origen
      filtrosEstado
      filtroFecha
      columnas {
        clave
        etiqueta
        tipo
      }
    }
  }
`;

const GENERAR_REPORTE_MANUAL_MUTATION = `
  mutation GenerarReporteManual($input: ReporteManualInput!) {
    generarReporteManual(input: $input) {
      reporteId
      titulo
      tipoGraficoSugerido
      consultaSqlEjecutada
      columnas
      filasJson
      filasTruncadas
      urlDescargaPdf
      urlDescargaExcel
    }
  }
`;

export async function fetchEntidadesReporte(): Promise<EntidadReporte[]> {
  const result = await ms1GraphqlClient<{ listarEntidadesReporte: EntidadReporte[] }>(
    LISTAR_ENTIDADES_REPORTE_QUERY
  );
  return result.listarEntidadesReporte;
}

export async function generarReporteManual(
  input: ReporteManualInput
): Promise<ReporteGenerativoPayload> {
  const result = await ms1GraphqlClient<{ generarReporteManual: ReporteGenerativoPayload }>(
    GENERAR_REPORTE_MANUAL_MUTATION,
    { input }
  );
  return result.generarReporteManual;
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
        filasTruncadas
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
  const raw = (res.data?.citas || res.citas || []) as any[];
  const citas = raw.map((c) => normalizeCita(c) as unknown as CitaItem);
  return {
    citas,
    total: res.data?.total || res.total || citas.length,
    mlDisponible: res.data?.mlDisponible ?? false,
  };
}
