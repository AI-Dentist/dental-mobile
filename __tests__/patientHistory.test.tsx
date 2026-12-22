import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { PatientCitasTab } from '../src/patient/PatientCitasTab';
import { clearOfflineCache } from '../src/patient/offlineCache';
import * as patientApi from '../src/patient/patientApi';

jest.mock('../src/patient/patientApi', () => ({
  fetchMiPerfil: jest.fn(),
  fetchMisCuotas: jest.fn(),
  fetchMisPagos: jest.fn(),
  generarQrCuota: jest.fn(),
  verificarPagoQr: jest.fn(),
  fetchMisCitas: jest.fn(),
  fetchHorarios: jest.fn(),
  agendarCita: jest.fn(),
  cancelarCita: jest.fn(),
  newIdempotencyKey: jest.fn(() => 'mob-test-key'),
}));

jest.mock('../src/native/resources', () => ({
  authenticateWithBiometrics: jest.fn().mockResolvedValue({ success: true }),
  captureDocumentImage: jest.fn(),
  pickDocumentImage: jest.fn(),
  scheduleLocalNotification: jest.fn().mockResolvedValue('notif-1'),
  scheduleAppointmentReminder: jest.fn(),
  hapticFeedback: jest.fn(),
}));

describe('Patient Treatment History & Offline Citas', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await clearOfflineCache();
    (patientApi.fetchHorarios as jest.Mock).mockResolvedValue([]);
  });

  it('PatientCitasTab renders treatment history section with completed appointments and billed receipts', async () => {
    (patientApi.fetchMisCitas as jest.Mock).mockResolvedValueOnce([
      { id: 'c-done', estado: 'COMPLETADA', fechaHora: '2026-11-15 10:00:00', motivo: 'Endodoncia' },
      { id: 'c-next', estado: 'RESERVADA', fechaHora: '2026-12-29 11:00:00', motivo: 'Control' },
    ]);
    (patientApi.fetchMisPagos as jest.Mock).mockResolvedValueOnce([
      { id: 'rec-2', numeroRecibo: 'REC-002', concepto: 'Endodoncia molar', montoTotalBs: 1200, fechaEmision: '2026-11-15' },
    ]);

    const { getByTestId, getByText } = await render(<PatientCitasTab />);
    await waitFor(() => expect(getByTestId('treatment-history-section')).toBeTruthy(), { timeout: 4000 });
    expect(getByTestId('cita-c-next')).toBeTruthy();
    expect(getByTestId('treatment-cita-c-done')).toBeTruthy();
    expect(getByTestId('treatment-pago-rec-2')).toBeTruthy();
    expect(getByText(/Endodoncia molar/)).toBeTruthy();
  });
});
