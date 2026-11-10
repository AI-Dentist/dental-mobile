import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { CitasScreen } from '../src/screens/CitasScreen';
import * as adminApi from '../src/api/adminApi';
import * as resources from '../src/native/resources';

(global as any).IS_REACT_ACT_ENVIRONMENT = true;
jest.setTimeout(30000);

jest.mock('../src/api/adminApi');

jest.mock('../src/native/resources', () => ({
  ...jest.requireActual('../src/native/resources'),
  scheduleLocalNotification: jest.fn().mockResolvedValue('mock-notif-id-123'),
  scheduleAppointmentReminder: jest.fn(),
}));

describe('Local reminders derived from actual MS3 appointments (S5, S6)', () => {
  const mockCitas: { citas: adminApi.CitaItem[]; total: number; mlDisponible: boolean } = {
    total: 2,
    mlDisponible: true,
    citas: [
      {
        id: 'cita-real-001',
        pacienteId: 'pac-101',
        odontologoId: 'odo-201',
        fechaHora: '2026-11-20 10:30:00',
        estado: 'RESERVADA',
        motivo: 'Limpieza dental y profilaxis',
        nivelRiesgo: 'BAJO',
        probabilidadNoShow: 0.12,
        accionRecomendada: 'Confirmar por WhatsApp',
        featuresImputadas: [],
      },
      {
        id: 'cita-real-002',
        pacienteId: 'pac-102',
        odontologoId: 'odo-202',
        fechaHora: '2026-11-21 15:00:00',
        estado: 'RESERVADA',
        motivo: 'Endodoncia pieza 14',
        nivelRiesgo: 'ALTO',
        probabilidadNoShow: 0.78,
        accionRecomendada: 'Llamar al paciente 24h antes',
        featuresImputadas: ['distancia_km'],
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (adminApi.fetchCitas as jest.Mock).mockResolvedValue(mockCitas);
  });

  it('schedules local reminder for an individual real MS3 appointment', async () => {
    (resources.scheduleAppointmentReminder as jest.Mock).mockResolvedValue({
      notificationId: 'notif-single-001',
      citaId: 'cita-real-001',
      fechaHora: '2026-11-20 10:30:00',
      secondsAhead: 3600,
    });

    const { getByTestId, findByTestId } = await render(<CitasScreen />);

    const card = await findByTestId('cita-card-cita-real-001');
    expect(card).toBeTruthy();

    const reminderBtn = getByTestId('cita-reminder-btn-cita-real-001');
    expect(reminderBtn).toBeTruthy();

    fireEvent.press(reminderBtn);

    await waitFor(() => {
      expect(resources.scheduleAppointmentReminder).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'cita-real-001',
          motivo: 'Limpieza dental y profilaxis',
          fechaHora: '2026-11-20 10:30:00',
        })
      );
    });

    await waitFor(() => {
      expect(getByTestId('cita-reminder-status-cita-real-001')).toBeTruthy();
    });
  });

  it('syncs local reminders for all appointments loaded from MS3', async () => {
    (resources.scheduleAppointmentReminder as jest.Mock).mockImplementation((cita) =>
      Promise.resolve({
        notificationId: `notif-${cita.id}`,
        citaId: cita.id,
        fechaHora: cita.fechaHora,
        secondsAhead: 1800,
      })
    );

    const { getByTestId, findByTestId } = await render(<CitasScreen />);

    await findByTestId('cita-card-cita-real-001');

    const syncBtn = getByTestId('sync-all-reminders-btn');
    expect(syncBtn).toBeTruthy();

    fireEvent.press(syncBtn);

    await waitFor(() => {
      expect(resources.scheduleAppointmentReminder).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(getByTestId('sync-reminders-status')).toBeTruthy();
    });
  });
});
