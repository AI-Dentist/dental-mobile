import { ejecutarAgenteErp, fetchCitas } from '../src/api/adminApi';

describe('S6 Admin APIs: Reportes e IA y Citas MS3', () => {
  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('ejecutarAgenteErp sends prompt and returns agent answer + report payload', async () => {
    const mockResponse = {
      interaccionId: 'int-123',
      fechaEjecucion: '2026-11-10T12:00:00Z',
      instruccionOriginal: '¿Cuáles fueron los ingresos del mes?',
      respuestaNaturalAgente: 'Los ingresos del mes sumaron Bs. 14,500.',
      toolsMcpInvocadas: ['consultar_ingresos'],
      notificacionN8nEnviada: false,
      reporteGenerado: {
        reporteId: 'rep-456',
        consultaSqlEjecutada: 'SELECT SUM(monto) FROM movimientos;',
        columnas: ['total'],
        filasJson: '[{"total": 14500}]',
        tipoGraficoSugerido: 'BAR',
        urlDescargaExcel: '/export/rep-456/xlsx',
        urlDescargaPdf: '/export/rep-456/pdf',
        titulo: 'Reporte de Ingresos Mensuales',
      },
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        data: {
          ejecutarAgenteErp: mockResponse,
        },
      }),
    });

    const res = await ejecutarAgenteErp('¿Cuáles fueron los ingresos del mes?');
    expect(res.interaccionId).toBe('int-123');
    expect(res.respuestaNaturalAgente).toBe('Los ingresos del mes sumaron Bs. 14,500.');
    expect(res.reporteGenerado?.reporteId).toBe('rep-456');
    expect(res.reporteGenerado?.titulo).toBe('Reporte de Ingresos Mensuales');
  });

  it('fetchCitas returns citas with ML no-show risk and imputed features', async () => {
    const mockCitasData = {
      success: true,
      data: {
        citas: [
          {
            id: 'cita-001',
            pacienteId: 'pac-1',
            odontologoId: 'odo-1',
            motivo: 'Extracción de molar',
            estado: 'RESERVADA' as const,
            fechaHora: '2026-11-12T09:00:00',
            probabilidadNoShow: 0.85,
            nivelRiesgo: 'ALTO' as const,
            accionRecomendada: 'Llamar al paciente para confirmar asistencia',
            featuresImputadas: ['edad', 'anticipacionReserva'],
            datosEntrenamientoSinteticos: true,
          },
        ],
        total: 1,
        mlDisponible: true,
      },
      timestamp: '2026-11-10T12:00:00Z',
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => mockCitasData,
    });

    const res = await fetchCitas();
    expect(res.total).toBe(1);
    expect(res.mlDisponible).toBe(true);
    expect(res.citas[0].id).toBe('cita-001');
    expect(res.citas[0].nivelRiesgo).toBe('ALTO');
    expect(res.citas[0].probabilidadNoShow).toBe(0.85);
    expect(res.citas[0].featuresImputadas).toContain('anticipacionReserva');
  });
});
