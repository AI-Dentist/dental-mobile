import React, { act } from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { KpisScreen } from '../src/screens/KpisScreen';
import * as kpisApi from '../src/kpis/kpisApi';
import { validateKpiPeriod } from '../src/kpis/kpisPeriod';

(global as any).IS_REACT_ACT_ENVIRONMENT = true;
jest.setTimeout(30000);

jest.mock('../src/kpis/kpisApi');

describe('Ten real KPIs with editable period, drilldown chart/table (S1, S4, S5, S6)', () => {
  const mockFinancieros: kpisApi.KpisFinancieros = {
    fechaInicio: '2026-11-01T00:00:00',
    fechaFin: '2026-11-30T23:59:59',
    ingresos: {
      totalBs: 25400.5,
      cantidadMovimientos: 18,
      montoNominalQrBs: 5400.0,
      seriePorDia: [
        { fecha: '2026-11-05', montoBs: 5000.0 },
        { fecha: '2026-11-12', montoBs: 12000.5 },
      ],
    },
    morosidad: {
      cuotasVencidas: 3,
      cuotasExigibles: 20,
      porcentaje: 15.0,
      montoVencidoBs: 4500.0,
      detalle: [
        {
          cuotaId: 'cuota-01',
          ordenCobroId: 'ord-01',
          pacienteId: 'pac-01',
          pacienteNombre: 'Maria Lopez',
          numeroCuota: 2,
          montoBs: 1500.0,
          fechaVencimiento: '2026-11-02',
          diasAtraso: 14,
        },
      ],
    },
    serviciosMasSolicitados: [
      { servicioId: 'srv-01', nombre: 'Limpieza Ultrasónica', cantidad: 12, montoBs: 2400.0 },
    ],
    flujoCaja: {
      totalIngresosBs: 25400.5,
      totalEgresosBs: 8900.0,
      saldoNetoBs: 16500.5,
      seriePorDia: [
        { fecha: '2026-11-05', ingresosBs: 5000.0, egresosBs: 1000.0, saldoBs: 4000.0 },
      ],
    },
    cobranzaPorMetodo: [
      { metodoPago: 'EFECTIVO', cantidad: 10, montoBs: 15000.0, porcentajeMonto: 59.05, montoNominal: false },
      { metodoPago: 'QR_PAGOFACIL', cantidad: 6, montoBs: 5400.0, porcentajeMonto: 21.26, montoNominal: true },
      { metodoPago: 'TRANSFERENCIA', cantidad: 2, montoBs: 5000.5, porcentajeMonto: 19.69, montoNominal: false },
    ],
  };

  const mockAgendaStock: kpisApi.KpisAgendaStockData = {
    periodo: { desde: '2026-11-01', hasta: '2026-11-30' },
    pacientesFrecuentes: [
      { pacienteId: 'pac-frec-01', totalCitas: 4, completadas: 4 },
    ],
    inasistencia: {
      citasEvaluadas: 15,
      noAsistio: 3,
      porcentaje: 20.0,
      detalle: [
        { citaId: 'cita-ina-01', pacienteId: 'pac-01', odontologoId: 'odo-01', fechaHora: '2026-11-08 09:00:00' },
      ],
    },
    horariosPico: {
      porDiaHora: [{ diaSemana: 1, hora: 9, citas: 5 }],
      top: [{ diaSemana: 1, hora: 9, citas: 5 }],
    },
    insumosCriticos: [
      { insumoId: 'ins-01', nombre: 'Guantes de látex M', stockActual: 2, stockMinimo: 10, bajoMinimo: true, salidasPeriodo: 45 },
    ],
    productividadOdontologos: [
      { odontologoId: 'odo-top-01', citasTotales: 10, citasCompletadas: 8, tasaCompletadas: 80.0 },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (kpisApi.fetchKpisFinancieros as jest.Mock).mockResolvedValue(mockFinancieros);
    (kpisApi.fetchKpisAgendaStock as jest.Mock).mockResolvedValue(mockAgendaStock);
  });

  it('validates S4 period rules (format, start <= end, max 366 days)', () => {
    expect(validateKpiPeriod('invalid', '2026-11-30').valid).toBe(false);
    expect(validateKpiPeriod('2026-11-30', '2026-11-01').valid).toBe(false);
    expect(validateKpiPeriod('2025-01-01', '2026-06-01').valid).toBe(false); // >366 days
    const validRes = validateKpiPeriod('2026-11-01', '2026-11-30');
    expect(validRes.valid).toBe(true);
    expect(validRes.fechaInicioIso).toBe('2026-11-01T00:00:00');
    expect(validRes.fechaFinIso).toBe('2026-11-30T23:59:59');
  });

  it('rejects invalid period (desde > hasta) in UI and shows validation error without backend call', async () => {
    const { getByTestId } = await render(<KpisScreen />);

    await waitFor(() => {
      expect(getByTestId('kpi-1-ingresos')).toBeTruthy();
    });

    const desdeInput = getByTestId('kpi-desde-input');
    const hastaInput = getByTestId('kpi-hasta-input');

    await act(async () => {
      fireEvent.changeText(desdeInput, '2026-11-25');
      fireEvent.changeText(hastaInput, '2026-11-10');
    });

    (kpisApi.fetchKpisFinancieros as jest.Mock).mockClear();
    (kpisApi.fetchKpisAgendaStock as jest.Mock).mockClear();

    await act(async () => {
      fireEvent.press(getByTestId('kpi-filter-btn'));
    });

    await waitFor(() => {
      expect(getByTestId('kpi-period-error')).toBeTruthy();
    });

    expect(kpisApi.fetchKpisFinancieros).not.toHaveBeenCalled();
    expect(kpisApi.fetchKpisAgendaStock).not.toHaveBeenCalled();
  });

  it('reloads both MS1 and MS3 KPIs when a valid custom period is submitted', async () => {
    const { getByTestId } = await render(<KpisScreen />);

    await waitFor(() => {
      expect(getByTestId('kpi-1-ingresos')).toBeTruthy();
    });

    const desdeInput = getByTestId('kpi-desde-input');
    const hastaInput = getByTestId('kpi-hasta-input');

    await act(async () => {
      fireEvent.changeText(desdeInput, '2026-10-01');
      fireEvent.changeText(hastaInput, '2026-10-31');
    });

    (kpisApi.fetchKpisFinancieros as jest.Mock).mockClear();
    (kpisApi.fetchKpisAgendaStock as jest.Mock).mockClear();

    await act(async () => {
      fireEvent.press(getByTestId('kpi-filter-btn'));
    });

    await waitFor(() => {
      expect(kpisApi.fetchKpisFinancieros).toHaveBeenCalledWith(
        '2026-10-01T00:00:00',
        '2026-10-31T23:59:59'
      );
      expect(kpisApi.fetchKpisAgendaStock).toHaveBeenCalledWith(
        '2026-10-01',
        '2026-10-31'
      );
    });
  });

  it('opens drilldown modal with chart and backing table when tapping KPI 1 (Ingresos)', async () => {
    const { getByTestId, queryByTestId } = await render(<KpisScreen />);

    await waitFor(() => {
      expect(getByTestId('kpi-1-ingresos')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByTestId('kpi-1-ingresos'));
    });

    await waitFor(() => {
      expect(getByTestId('kpi-drilldown-modal')).toBeTruthy();
      expect(getByTestId('drilldown-chart')).toBeTruthy();
      expect(getByTestId('drilldown-table')).toBeTruthy();
    });

    // Close drilldown
    await act(async () => {
      fireEvent.press(getByTestId('close-drilldown-btn'));
    });

    await waitFor(() => {
      expect(queryByTestId('kpi-drilldown-modal')).toBeNull();
    });
  });

  it('opens drilldown modal with morosidad cuotas table when tapping KPI 2 (Morosidad)', async () => {
    const { getByTestId } = await render(<KpisScreen />);

    await waitFor(() => {
      expect(getByTestId('kpi-2-morosidad')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByTestId('kpi-2-morosidad'));
    });

    await waitFor(() => {
      expect(getByTestId('kpi-drilldown-modal')).toBeTruthy();
      expect(getByTestId('drilldown-chart')).toBeTruthy();
      expect(getByTestId('drilldown-table')).toBeTruthy();
    });
  });
});
