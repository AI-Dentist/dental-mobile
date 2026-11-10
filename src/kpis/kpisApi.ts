import { ms1GraphqlClient } from '../api/client';
import { apiFetch } from '../api/client';
import { config } from '../config/env';

export interface KpiSerieDia {
  fecha: string;
  montoBs: number;
}

export interface KpiIngresos {
  totalBs: number;
  cantidadMovimientos: number;
  montoNominalQrBs: number;
  seriePorDia: KpiSerieDia[];
}

export interface KpiCuotaVencida {
  cuotaId: string;
  ordenCobroId: string;
  pacienteId: string;
  pacienteNombre: string;
  numeroCuota: number;
  montoBs: number;
  fechaVencimiento: string;
  diasAtraso: number;
}

export interface KpiMorosidad {
  cuotasVencidas: number;
  cuotasExigibles: number;
  porcentaje: number;
  montoVencidoBs: number;
  detalle: KpiCuotaVencida[];
}

export interface KpiServicioRanking {
  servicioId: string;
  nombre: string;
  cantidad: number;
  montoBs: number;
}

export interface KpiFlujoDia {
  fecha: string;
  ingresosBs: number;
  egresosBs: number;
  saldoBs: number;
}

export interface KpiFlujoCaja {
  totalIngresosBs: number;
  totalEgresosBs: number;
  saldoNetoBs: number;
  seriePorDia: KpiFlujoDia[];
}

export interface KpiCobranzaMetodo {
  metodoPago: 'EFECTIVO' | 'QR_PAGOFACIL' | 'TRANSFERENCIA';
  cantidad: number;
  montoBs: number;
  porcentajeMonto: number;
  montoNominal: boolean;
}

export interface KpisFinancieros {
  fechaInicio: string;
  fechaFin: string;
  ingresos: KpiIngresos;
  morosidad: KpiMorosidad;
  serviciosMasSolicitados: KpiServicioRanking[];
  flujoCaja: KpiFlujoCaja;
  cobranzaPorMetodo: KpiCobranzaMetodo[];
}

// MS3 REST KPIs
export interface PacienteFrecuente {
  pacienteId: string;
  totalCitas: number;
  completadas: number;
}

export interface DetalleInasistencia {
  citaId: string;
  pacienteId: string;
  odontologoId: string;
  fechaHora: string;
}

export interface KpiInasistencia {
  citasEvaluadas: number;
  noAsistio: number;
  porcentaje: number;
  detalle: DetalleInasistencia[];
}

export interface HorarioPico {
  diaSemana: number;
  hora: number;
  citas: number;
}

export interface InsumoCritico {
  insumoId: string;
  nombre: string;
  stockActual: number;
  stockMinimo: number;
  bajoMinimo: boolean;
  salidasPeriodo: number;
}

export interface ProductividadOdontologo {
  odontologoId: string;
  citasTotales: number;
  citasCompletadas: number;
  tasaCompletadas: number;
}

export interface KpisAgendaStockData {
  periodo: { desde: string; hasta: string };
  pacientesFrecuentes: PacienteFrecuente[];
  inasistencia: KpiInasistencia;
  horariosPico: { porDiaHora: HorarioPico[]; top: HorarioPico[] };
  insumosCriticos: InsumoCritico[];
  productividadOdontologos: ProductividadOdontologo[];
}

export interface KpisAgendaStockResponse {
  success: boolean;
  data: KpisAgendaStockData;
  timestamp: string;
}

const OBTENER_KPIS_FINANCIEROS_QUERY = `
  query ObtenerKpisFinancieros($fechaInicio: DateTime!, $fechaFin: DateTime!) {
    obtenerKpisFinancieros(fechaInicio: $fechaInicio, fechaFin: $fechaFin) {
      fechaInicio
      fechaFin
      ingresos {
        totalBs
        cantidadMovimientos
        montoNominalQrBs
        seriePorDia {
          fecha
          montoBs
        }
      }
      morosidad {
        cuotasVencidas
        cuotasExigibles
        porcentaje
        montoVencidoBs
        detalle {
          cuotaId
          ordenCobroId
          pacienteId
          pacienteNombre
          numeroCuota
          montoBs
          fechaVencimiento
          diasAtraso
        }
      }
      serviciosMasSolicitados {
        servicioId
        nombre
        cantidad
        montoBs
      }
      flujoCaja {
        totalIngresosBs
        totalEgresosBs
        saldoNetoBs
        seriePorDia {
          fecha
          ingresosBs
          egresosBs
          saldoBs
        }
      }
      cobranzaPorMetodo {
        metodoPago
        cantidad
        montoBs
        porcentajeMonto
        montoNominal
      }
    }
  }
`;

export async function fetchKpisFinancieros(
  fechaInicio: string,
  fechaFin: string
): Promise<KpisFinancieros> {
  const data = await ms1GraphqlClient<{ obtenerKpisFinancieros: KpisFinancieros }>(
    OBTENER_KPIS_FINANCIEROS_QUERY,
    { fechaInicio, fechaFin }
  );
  return data.obtenerKpisFinancieros;
}

export async function fetchKpisAgendaStock(
  desde: string,
  hasta: string
): Promise<KpisAgendaStockData> {
  const url = `${config.endpoints.ms3Kpis}?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`;
  const response = await apiFetch<KpisAgendaStockResponse>(url);
  return response.data;
}
