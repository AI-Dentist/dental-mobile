import { fetchKpisFinancieros, fetchKpisAgendaStock } from '../src/kpis/kpisApi';

describe('S6 KPI contracts against MS1 & MS3 fixture envelopes', () => {
  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('correctly maps MS1 obtenerKpisFinancieros GraphQL response', async () => {
    const mockKpisFinancieros = {
      fechaInicio: '2026-11-01T00:00:00',
      fechaFin: '2026-11-30T23:59:59',
      ingresos: {
        totalBs: 14500.5,
        cantidadMovimientos: 18,
        montoNominalQrBs: 3500.0,
        seriePorDia: [{ fecha: '2026-11-05', montoBs: 1500 }],
      },
      morosidad: {
        cuotasVencidas: 3,
        cuotasExigibles: 15,
        porcentaje: 20.0,
        montoVencidoBs: 1200.0,
        detalle: [],
      },
      serviciosMasSolicitados: [
        {
          servicioId: 'srv-1',
          nombre: 'Limpieza dental',
          cantidad: 12,
          montoBs: 2400,
        },
      ],
      flujoCaja: {
        totalIngresosBs: 14500.5,
        totalEgresosBs: 4200.0,
        saldoNetoBs: 10300.5,
        seriePorDia: [],
      },
      cobranzaPorMetodo: [
        {
          metodoPago: 'EFECTIVO' as const,
          cantidad: 10,
          montoBs: 8000,
          porcentajeMonto: 55.17,
          montoNominal: false,
        },
        {
          metodoPago: 'QR_PAGOFACIL' as const,
          cantidad: 5,
          montoBs: 3500,
          porcentajeMonto: 24.14,
          montoNominal: true,
        },
        {
          metodoPago: 'TRANSFERENCIA' as const,
          cantidad: 3,
          montoBs: 3000,
          porcentajeMonto: 20.69,
          montoNominal: false,
        },
      ],
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        data: {
          obtenerKpisFinancieros: mockKpisFinancieros,
        },
      }),
    });

    const res = await fetchKpisFinancieros('2026-11-01T00:00:00', '2026-11-30T23:59:59');
    expect(res.ingresos.totalBs).toBe(14500.5);
    expect(res.ingresos.montoNominalQrBs).toBe(3500.0);
    expect(res.morosidad.porcentaje).toBe(20.0);
    expect(res.flujoCaja.saldoNetoBs).toBe(10300.5);
    expect(res.cobranzaPorMetodo).toHaveLength(3);
    expect(res.cobranzaPorMetodo.find((m) => m.metodoPago === 'QR_PAGOFACIL')?.montoNominal).toBe(true);
  });

  it('correctly maps MS3 GET /api/agendamiento/kpis response envelope', async () => {
    const mockAgendaStockData = {
      periodo: { desde: '2026-11-01', hasta: '2026-11-30' },
      pacientesFrecuentes: [
        { pacienteId: 'pac-1', totalCitas: 4, completadas: 3 },
      ],
      inasistencia: {
        citasEvaluadas: 10,
        noAsistio: 2,
        porcentaje: 20.0,
        detalle: [
          {
            citaId: 'cita-1',
            pacienteId: 'pac-1',
            odontologoId: 'odo-1',
            fechaHora: '2026-11-04T10:00:00',
          },
        ],
      },
      horariosPico: {
        porDiaHora: [{ diaSemana: 1, hora: 9, citas: 3 }],
        top: [{ diaSemana: 1, hora: 9, citas: 3 }],
      },
      insumosCriticos: [
        {
          insumoId: 'ins-1',
          nombre: 'Guantes de látex',
          stockActual: 2,
          stockMinimo: 5,
          bajoMinimo: true,
          salidasPeriodo: 12,
        },
      ],
      productividadOdontologos: [
        {
          odontologoId: 'odo-1',
          citasTotales: 8,
          citasCompletadas: 6,
          tasaCompletadas: 75.0,
        },
      ],
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        data: mockAgendaStockData,
        timestamp: '2026-11-10T00:00:00Z',
      }),
    });

    const res = await fetchKpisAgendaStock('2026-11-01', '2026-11-30');
    expect(res.inasistencia.porcentaje).toBe(20.0);
    expect(res.pacientesFrecuentes).toHaveLength(1);
    expect(res.insumosCriticos[0].bajoMinimo).toBe(true);
    expect(res.productividadOdontologos[0].tasaCompletadas).toBe(75.0);
  });
});
