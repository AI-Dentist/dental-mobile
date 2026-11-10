import {
  fetchEntidadesReporte,
  generarReporteManual,
  EntidadReporte,
  ReporteGenerativoPayload,
} from '../src/api/adminApi';

describe('S0-S2, S4 Report Builder API Contracts', () => {
  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('fetchEntidadesReporte maps listarEntidadesReporte with all S1 entities & columns', async () => {
    const mockEntidades: EntidadReporte[] = [
      {
        clave: 'citas',
        nombre: 'Reservas / Citas',
        origen: 'MS3',
        filtrosEstado: [
          'RESERVADA',
          'EN_ATENCION',
          'COMPLETADA',
          'CANCELADA',
          'REPROGRAMADA',
          'NO_ASISTIO',
        ],
        filtroFecha: true,
        columnas: [
          { clave: 'citaId', etiqueta: 'ID Cita', tipo: 'TEXTO' },
          { clave: 'pacienteNombre', etiqueta: 'Nombre Paciente', tipo: 'TEXTO' },
          { clave: 'odontologoNombre', etiqueta: 'Odontólogo', tipo: 'TEXTO' },
          { clave: 'fechaHora', etiqueta: 'Fecha y Hora', tipo: 'FECHA_HORA' },
          { clave: 'estado', etiqueta: 'Estado', tipo: 'TEXTO' },
          { clave: 'nivelRiesgo', etiqueta: 'Riesgo No-Show', tipo: 'TEXTO' },
        ],
      },
      {
        clave: 'pagos',
        nombre: 'Pagos y Recibos',
        origen: 'MS1',
        filtrosEstado: ['EFECTIVO', 'QR_PAGOFACIL', 'TRANSFERENCIA'],
        filtroFecha: true,
        columnas: [
          { clave: 'movimientoId', etiqueta: 'ID Pago', tipo: 'TEXTO' },
          { clave: 'montoBs', etiqueta: 'Monto (Bs)', tipo: 'MONEDA_BS' },
          { clave: 'metodoPago', etiqueta: 'Método de Pago', tipo: 'TEXTO' },
          { clave: 'montoNominal', etiqueta: 'Monto Nominal QR', tipo: 'BOOLEANO' },
        ],
      },
    ];

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        data: {
          listarEntidadesReporte: mockEntidades,
        },
      }),
    });

    const res = await fetchEntidadesReporte();
    expect(res).toHaveLength(2);
    expect(res[0].clave).toBe('citas');
    expect(res[0].columnas.map((c) => c.clave)).toContain('nivelRiesgo');
    expect(res[1].clave).toBe('pagos');
    expect(res[1].columnas.map((c) => c.clave)).toContain('montoNominal');
  });

  it('generarReporteManual executes mutation preserving columns order and returns filasTruncadas', async () => {
    const mockReporte: ReporteGenerativoPayload = {
      reporteId: 'rep-manual-999',
      titulo: 'Reporte de Reservas / Citas (2026-11-01 al 2026-11-30)',
      tipoGraficoSugerido: 'TABLA',
      consultaSqlEjecutada: 'MS3 GET /api/agendamiento/reportes/citas',
      columnas: ['ID Cita', 'Fecha y Hora', 'Estado'],
      filasJson: '[{"ID Cita": "c-1", "Fecha y Hora": "2026-11-10 10:00", "Estado": "COMPLETADA"}]',
      filasTruncadas: true,
      urlDescargaPdf: '/api/v1/reports/export/rep-manual-999/pdf',
      urlDescargaExcel: '/api/v1/reports/export/rep-manual-999/xlsx',
    };

    let capturedBody: any = null;
    global.fetch = jest.fn().mockImplementation((_url, init) => {
      capturedBody = JSON.parse(init.body);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          data: {
            generarReporteManual: mockReporte,
          },
        }),
      });
    });

    const result = await generarReporteManual({
      entidad: 'citas',
      columnas: ['citaId', 'fechaHora', 'estado'],
      estado: 'COMPLETADA',
      fechaInicio: '2026-11-01T00:00:00',
      fechaFin: '2026-11-30T23:59:59',
    });

    expect(capturedBody.variables.input.entidad).toBe('citas');
    expect(capturedBody.variables.input.columnas).toEqual(['citaId', 'fechaHora', 'estado']);
    expect(capturedBody.variables.input.estado).toBe('COMPLETADA');
    expect(result.reporteId).toBe('rep-manual-999');
    expect(result.filasTruncadas).toBe(true);
    expect(result.tipoGraficoSugerido).toBe('TABLA');
  });
});
