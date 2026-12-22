import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { PatientHome } from '../src/patient/PatientHome';
import { PatientCuotasTab } from '../src/patient/PatientCuotasTab';
import { LiveSync } from '../src/patient/liveSync';
import { clearOfflineCache } from '../src/patient/offlineCache';
import { NativeToolsScreen } from '../src/screens/NativeToolsScreen';
import * as patientApi from '../src/patient/patientApi';
import * as adminApi from '../src/api/adminApi';
import * as resources from '../src/native/resources';

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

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

jest.mock('../src/api/adminApi', () => ({
  analizarRadiografia: jest.fn(),
}));

jest.mock('../src/native/resources', () => ({
  authenticateWithBiometrics: jest.fn().mockResolvedValue({ success: true }),
  captureDocumentImage: jest.fn(),
  pickDocumentImage: jest.fn(),
  scheduleLocalNotification: jest.fn().mockResolvedValue('notif-1'),
  scheduleAppointmentReminder: jest.fn().mockResolvedValue({
    notificationId: 'notif-rem-1',
    citaId: 'c1',
    fechaHora: '2026-12-25 10:00:00',
    secondsAhead: 3600,
  }),
  hapticFeedback: jest.fn(),
}));

describe('Patient Portal, LiveSync, and Radiograph AI Scanner', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await clearOfflineCache();
    (patientApi.fetchMisCitas as jest.Mock).mockResolvedValue([]);
    (patientApi.fetchHorarios as jest.Mock).mockResolvedValue([]);
    (patientApi.fetchMiPerfil as jest.Mock).mockResolvedValue({
      id: 'pac-1',
      ciNit: '1234567',
      nombres: 'Carlos',
      apellidos: 'Justiniano',
    });
    (patientApi.fetchMisCuotas as jest.Mock).mockResolvedValue([
      {
        id: 'cuota-1',
        numeroCuota: 1,
        montoCuotaBs: 350,
        fechaVencimiento: '2026-12-30',
        estado: 'PENDIENTE',
      },
    ]);
    (patientApi.fetchMisPagos as jest.Mock).mockResolvedValue([]);
  });

  it('PatientHome switches between citas, cuotas, and perfil tabs', async () => {
    const { getByTestId, getByText, unmount } = await render(<PatientHome />);

    await waitFor(() => expect(getByTestId('patient-citas-tab')).toBeTruthy(), { timeout: 4000 });

    fireEvent.press(getByTestId('patient-tab-cuotas'));
    await waitFor(() => expect(getByTestId('patient-cuotas-tab')).toBeTruthy(), { timeout: 4000 });

    fireEvent.press(getByTestId('patient-tab-perfil'));
    await waitFor(() => expect(getByTestId('patient-perfil-tab')).toBeTruthy(), { timeout: 4000 });
    await waitFor(() => expect(getByText('Carlos Justiniano')).toBeTruthy(), { timeout: 4000 });
    unmount();
  });

  it('PatientCuotasTab renders installments and opens QR modal with demo notice on MOCK- tx', async () => {
    (patientApi.generarQrCuota as jest.Mock).mockResolvedValue({
      id: 'qr-1',
      cuotaId: 'cuota-1',
      pagofacilTransactionId: 'MOCK-12345',
      qrImagenBase64: 'iVBORw0KGgo=',
      montoBs: 350,
      estado: 'GENERADO',
    });

    const { getByTestId, getByText, unmount } = await render(<PatientCuotasTab />);

    await waitFor(() => expect(getByTestId('cuota-cuota-1')).toBeTruthy());
    expect(getByText(/Cuota 1 · Bs 350/)).toBeTruthy();

    fireEvent.press(getByTestId('pagar-cuota-1'));

    await waitFor(() => {
      expect(getByTestId('qr-modal')).toBeTruthy();
      expect(getByTestId('qr-image')).toBeTruthy();
      expect(getByTestId('qr-mock-notice')).toBeTruthy();
    });
    unmount();
  });

  it('LiveSync.tick detects newly added appointment and paid installment and fires notifications', async () => {
    const sync = new LiveSync(60000);
    (patientApi.fetchMisCitas as jest.Mock).mockResolvedValueOnce([]);
    (patientApi.fetchMisCuotas as jest.Mock).mockResolvedValueOnce([
      { id: 'q1', numeroCuota: 1, montoCuotaBs: 100, estado: 'PENDIENTE' },
    ]);

    await sync.tick();
    expect(resources.scheduleLocalNotification).not.toHaveBeenCalled();

    (patientApi.fetchMisCitas as jest.Mock).mockResolvedValueOnce([
      { id: 'c1', estado: 'RESERVADA', fechaHora: '2026-12-28 09:00:00' },
    ]);
    (patientApi.fetchMisCuotas as jest.Mock).mockResolvedValueOnce([
      { id: 'q1', numeroCuota: 1, montoCuotaBs: 100, estado: 'PAGADA' },
    ]);

    await sync.tick();
    expect(resources.scheduleLocalNotification).toHaveBeenCalledTimes(2);
    expect(resources.scheduleLocalNotification).toHaveBeenCalledWith(
      'Nueva cita',
      'Cita registrada para 2026-12-28 09:00:00',
      1
    );
    expect(resources.scheduleLocalNotification).toHaveBeenCalledWith(
      'Pago confirmado',
      'Cuota 1: PAGADA',
      1
    );
  });

  it('NativeToolsScreen sends captured radiograph to MS2 AI and renders findings', async () => {
    (resources.captureDocumentImage as jest.Mock).mockResolvedValue('file:///tmp/xray.jpg');
    (adminApi.analizarRadiografia as jest.Mock).mockResolvedValue({
      resumen: 'Análisis YOLO11 completado',
      hallazgos: [{ clase: 'Caries', confianza: 0.91 }],
    });

    const { getByTestId, getByText, unmount } = await render(<NativeToolsScreen />);

    fireEvent.press(getByTestId('camera-btn'));
    await waitFor(() => expect(getByTestId('analyze-radiograph-btn')).toBeTruthy());

    fireEvent.press(getByTestId('analyze-radiograph-btn'));
    await waitFor(() => {
      expect(adminApi.analizarRadiografia).toHaveBeenCalledWith('file:///tmp/xray.jpg');
      expect(getByTestId('ai-radiograph-result')).toBeTruthy();
      expect(getByText(/Caries \(91%\)/)).toBeTruthy();
    });
    unmount();
  });

  it('PatientCuotasTab renders account summary and falls back to offline cache when offline', async () => {
    (patientApi.fetchMisPagos as jest.Mock).mockResolvedValueOnce([
      { id: 'rec-1', numeroRecibo: 'REC-001', concepto: 'Profilaxis', montoTotalBs: 200, fechaEmision: '2026-12-01' },
    ]);

    const first = await render(<PatientCuotasTab />);
    await waitFor(() => expect(first.getByTestId('account-summary-card')).toBeTruthy());
    expect(first.getByText(/Total Pendiente: Bs 350\.00/)).toBeTruthy();
    expect(first.getByText(/Total Pagado: Bs 200\.00/)).toBeTruthy();
    expect(first.queryByTestId('offline-banner')).toBeNull();
    first.unmount();

    (patientApi.fetchMiPerfil as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));
    const second = await render(<PatientCuotasTab />);
    await waitFor(() => expect(second.getByTestId('offline-banner')).toBeTruthy(), { timeout: 4000 });
    expect(second.getByText(/Total Pendiente: Bs 350\.00/)).toBeTruthy();
    expect(second.getByTestId('pagar-cuota-1').props.accessibilityState?.disabled ?? true).toBeTruthy();
  });
});
