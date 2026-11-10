import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ManualReportBuilder } from '../src/screens/ManualReportBuilder';
import * as adminApi from '../src/api/adminApi';

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../src/api/adminApi');

describe('T1a - ManualReportBuilder Rendered Regression', () => {
  const mockEntidades: adminApi.EntidadReporte[] = [
    {
      clave: 'pagos',
      nombre: 'Pagos y Recibos',
      origen: 'MS1',
      filtrosEstado: ['EFECTIVO', 'QR_PAGOFACIL'],
      filtroFecha: true,
      columnas: [
        { clave: 'movimientoId', etiqueta: 'ID Pago', tipo: 'TEXTO' },
        { clave: 'montoBs', etiqueta: 'Monto', tipo: 'MONEDA_BS' },
      ],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (adminApi.fetchEntidadesReporte as jest.Mock).mockResolvedValue(mockEntidades);
  });

  it('renders report rows from filasJson in selected column order with truncation notice', async () => {
    const mockReporte: adminApi.ReporteGenerativoPayload = {
      reporteId: 'rep-872',
      titulo: 'Reporte de Pagos',
      tipoGraficoSugerido: 'TABLA',
      consultaSqlEjecutada: 'SELECT * FROM pagos',
      columnas: ['ID Pago', 'Monto'],
      filasJson: JSON.stringify([
        { 'ID Pago': 'PAG-001', Monto: 'ROW_SENTINEL_872' },
      ]),
      filasTruncadas: true,
      urlDescargaPdf: '/export/rep-872/pdf',
      urlDescargaExcel: '/export/rep-872/xlsx',
    };

    (adminApi.generarReporteManual as jest.Mock).mockResolvedValue(mockReporte);

    const { getByTestId, getByText } = await render(<ManualReportBuilder />);

    await waitFor(() => {
      expect(getByTestId('manual-report-builder')).toBeTruthy();
    });

    const btnPreview = getByTestId('btn-previsualizar');
    fireEvent.press(btnPreview);

    await waitFor(() => {
      expect(getByTestId('manual-report-preview-card')).toBeTruthy();
    });

    expect(getByTestId('filas-truncadas-notice')).toBeTruthy();
    expect(getByTestId('manual-report-table-container')).toBeTruthy();
    expect(getByText('ROW_SENTINEL_872')).toBeTruthy();
    expect(getByText('PAG-001')).toBeTruthy();
  });

  it('prefers filas array when available over filasJson', async () => {
    const mockReporte: adminApi.ReporteGenerativoPayload = {
      reporteId: 'rep-filas-array',
      titulo: 'Reporte de Pagos con Filas Directas',
      tipoGraficoSugerido: 'TABLA',
      consultaSqlEjecutada: 'SELECT * FROM pagos',
      columnas: ['ID Pago', 'Monto'],
      filas: [{ 'ID Pago': 'PAG-PREFER-FILAS', Monto: '150.00' }],
      filasJson: '[]',
      filasTruncadas: false,
      urlDescargaPdf: '/export/rep/pdf',
      urlDescargaExcel: '/export/rep/xlsx',
    };

    (adminApi.generarReporteManual as jest.Mock).mockResolvedValue(mockReporte);

    const { getByTestId, getByText, queryByTestId } = await render(<ManualReportBuilder />);

    await waitFor(() => {
      expect(getByTestId('manual-report-builder')).toBeTruthy();
    });

    fireEvent.press(getByTestId('btn-previsualizar'));

    await waitFor(() => {
      expect(getByTestId('manual-report-preview-card')).toBeTruthy();
    });

    expect(queryByTestId('filas-truncadas-notice')).toBeNull();
    expect(getByText('PAG-PREFER-FILAS')).toBeTruthy();
    expect(getByText('150.00')).toBeTruthy();
  });

  it('renders explicit empty notice when rows array is empty', async () => {
    const mockReporte: adminApi.ReporteGenerativoPayload = {
      reporteId: 'rep-empty',
      titulo: 'Reporte Vacío',
      tipoGraficoSugerido: 'TABLA',
      consultaSqlEjecutada: 'SELECT * FROM pagos WHERE 1=0',
      columnas: ['ID Pago', 'Monto'],
      filasJson: '[]',
      filasTruncadas: false,
      urlDescargaPdf: '/export/rep/pdf',
      urlDescargaExcel: '/export/rep/xlsx',
    };

    (adminApi.generarReporteManual as jest.Mock).mockResolvedValue(mockReporte);

    const { getByTestId, getByText } = await render(<ManualReportBuilder />);

    await waitFor(() => {
      expect(getByTestId('manual-report-builder')).toBeTruthy();
    });

    fireEvent.press(getByTestId('btn-previsualizar'));

    await waitFor(() => {
      expect(getByTestId('report-table-empty')).toBeTruthy();
    });

    expect(getByText('Sin registros disponibles para los filtros seleccionados.')).toBeTruthy();
  });

  it('renders explicit invalid notice when filasJson is malformed', async () => {
    const mockReporte: adminApi.ReporteGenerativoPayload = {
      reporteId: 'rep-invalid',
      titulo: 'Reporte Malformado',
      tipoGraficoSugerido: 'TABLA',
      consultaSqlEjecutada: 'SELECT * FROM pagos',
      columnas: ['ID Pago', 'Monto'],
      filasJson: '{ not-a-valid-json',
      filasTruncadas: false,
      urlDescargaPdf: '/export/rep/pdf',
      urlDescargaExcel: '/export/rep/xlsx',
    };

    (adminApi.generarReporteManual as jest.Mock).mockResolvedValue(mockReporte);

    const { getByTestId } = await render(<ManualReportBuilder />);

    await waitFor(() => {
      expect(getByTestId('manual-report-builder')).toBeTruthy();
    });

    fireEvent.press(getByTestId('btn-previsualizar'));

    await waitFor(() => {
      expect(getByTestId('report-table-invalid')).toBeTruthy();
    });
  });
});
