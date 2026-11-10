import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ReportesScreen } from '../src/screens/ReportesScreen';
import { ManualReportBuilder } from '../src/screens/ManualReportBuilder';
import * as resources from '../src/native/resources';
import * as adminApi from '../src/api/adminApi';

(global as any).IS_REACT_ACT_ENVIRONMENT = true;
jest.setTimeout(30000);

jest.mock('../src/native/resources', () => ({
  ...jest.requireActual('../src/native/resources'),
  authenticateWithBiometrics: jest.fn(),
  downloadAndShareReport: jest.fn(),
  scheduleLocalNotification: jest.fn(),
  requestSpeechRecognitionPermissions: jest.fn().mockResolvedValue(true),
}));

jest.mock('../src/api/adminApi');

describe('Biometric confirmation for sensitive export/share actions (S5, S6)', () => {
  const mockEntidades: adminApi.EntidadReporte[] = [
    {
      clave: 'pacientes',
      nombre: 'Pacientes',
      origen: 'MS1_ODONTOLOGIA',
      columnas: [{ clave: 'nombre', etiqueta: 'Nombre', tipo: 'TEXTO' }],
      filtrosEstado: [],
      filtroFecha: false,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (adminApi.fetchEntidadesReporte as jest.Mock).mockResolvedValue(mockEntidades);
  });

  it('cancels PDF export in ReportesScreen when biometrics is denied', async () => {
    (resources.authenticateWithBiometrics as jest.Mock).mockResolvedValue({
      success: false,
      error: 'User cancelled',
    });

    (adminApi.ejecutarAgenteErp as jest.Mock).mockResolvedValue({
      respuestaNaturalAgente: 'Reporte de prueba',
      reporteGenerado: {
        reporteId: 'rep-bio-1',
        titulo: 'Reporte Financiero',
        tipoGraficoSugerido: 'BARRAS',
        columnas: ['Concepto', 'Total'],
        filas: [{ Concepto: 'Ingresos', Total: '1000' }],
      },
    });

    const { getByTestId } = await render(<ReportesScreen />);

    const input = getByTestId('prompt-input');
    fireEvent.changeText(input, 'Generar reporte');
    await waitFor(() => {
      expect(input.props.value).toBe('Generar reporte');
    });

    fireEvent.press(getByTestId('send-prompt-btn'));

    await waitFor(() => {
      expect(getByTestId('export-pdf-btn')).toBeTruthy();
    });

    fireEvent.press(getByTestId('export-pdf-btn'));

    await waitFor(() => {
      expect(resources.authenticateWithBiometrics).toHaveBeenCalledTimes(1);
    });

    expect(resources.downloadAndShareReport).not.toHaveBeenCalled();
    expect(resources.scheduleLocalNotification).not.toHaveBeenCalled();
  });

  it('proceeds with PDF export in ReportesScreen when biometrics is approved', async () => {
    (resources.authenticateWithBiometrics as jest.Mock).mockResolvedValue({
      success: true,
    });
    (resources.downloadAndShareReport as jest.Mock).mockResolvedValue({
      success: true,
      localUri: 'file:///path/reporte.pdf',
    });

    (adminApi.ejecutarAgenteErp as jest.Mock).mockResolvedValue({
      respuestaNaturalAgente: 'Reporte de prueba',
      reporteGenerado: {
        reporteId: 'rep-bio-2',
        titulo: 'Reporte Aprobado',
        tipoGraficoSugerido: 'BARRAS',
        columnas: ['Concepto'],
        filas: [{ Concepto: 'Item' }],
      },
    });

    const { getByTestId } = await render(<ReportesScreen />);

    const input = getByTestId('prompt-input');
    fireEvent.changeText(input, 'Generar reporte');
    await waitFor(() => {
      expect(input.props.value).toBe('Generar reporte');
    });

    fireEvent.press(getByTestId('send-prompt-btn'));

    await waitFor(() => {
      expect(getByTestId('export-pdf-btn')).toBeTruthy();
    });

    fireEvent.press(getByTestId('export-pdf-btn'));

    await waitFor(() => {
      expect(resources.authenticateWithBiometrics).toHaveBeenCalledTimes(1);
      expect(resources.downloadAndShareReport).toHaveBeenCalledTimes(1);
      expect(resources.scheduleLocalNotification).toHaveBeenCalledTimes(1);
    });
  });

  it('cancels Excel export in ManualReportBuilder when biometrics is denied', async () => {
    (resources.authenticateWithBiometrics as jest.Mock).mockResolvedValue({
      success: false,
      error: 'Huella no reconocida',
    });

    (adminApi.generarReporteManual as jest.Mock).mockResolvedValue({
      reporteId: 'rep-manual-bio-1',
      titulo: 'Lista de Pacientes',
      columnas: ['Nombre'],
      filas: [{ Nombre: 'Juan Perez' }],
      filasTruncadas: false,
    });

    const { getByTestId } = await render(<ManualReportBuilder />);

    await waitFor(() => {
      expect(getByTestId('manual-report-builder')).toBeTruthy();
    });

    fireEvent.press(getByTestId('btn-previsualizar'));

    await waitFor(() => {
      expect(getByTestId('btn-export-xlsx')).toBeTruthy();
    });

    fireEvent.press(getByTestId('btn-export-xlsx'));

    await waitFor(() => {
      expect(resources.authenticateWithBiometrics).toHaveBeenCalledTimes(1);
    });

    expect(resources.downloadAndShareReport).not.toHaveBeenCalled();
    expect(resources.scheduleLocalNotification).not.toHaveBeenCalled();
  });
});
