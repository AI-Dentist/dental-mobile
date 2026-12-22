import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Image, Modal,
} from 'react-native';
import {
  fetchMiPerfil, fetchMisCuotas, fetchMisPagos, generarQrCuota, verificarPagoQr,
  CuotaPaciente, PagoPaciente, PerfilPaciente, QrPago,
} from './patientApi';
import { saveCacheEntry, loadCacheEntry } from './offlineCache';
import { patientStyles as s } from './PatientCitasTab';
import { hapticFeedback, authenticateWithBiometrics } from '../native/resources';

interface CuotasCachePayload {
  perfil: PerfilPaciente | null;
  cuotas: CuotaPaciente[];
  pagos: PagoPaciente[];
}

export const PatientCuotasTab: React.FC = () => {
  const [perfil, setPerfil] = useState<PerfilPaciente | null>(null);
  const [cuotas, setCuotas] = useState<CuotaPaciente[]>([]);
  const [pagos, setPagos] = useState<PagoPaciente[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineUpdatedAt, setOfflineUpdatedAt] = useState<string | null>(null);
  const [qr, setQr] = useState<QrPago | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    setOfflineUpdatedAt(null);
    try {
      const [p, c, pg] = await Promise.all([fetchMiPerfil(), fetchMisCuotas(), fetchMisPagos()]);
      setPerfil(p);
      setCuotas(c);
      setPagos(pg);
      await saveCacheEntry<CuotasCachePayload>('cuotas_estado', { perfil: p, cuotas: c, pagos: pg });
    } catch (e: any) {
      const cached = await loadCacheEntry<CuotasCachePayload>('cuotas_estado');
      if (cached) {
        setPerfil(cached.data.perfil);
        setCuotas(cached.data.cuotas);
        setPagos(cached.data.pagos);
        setOfflineUpdatedAt(cached.updatedAt);
      } else {
        setError(e.message || 'No se pudo cargar tu información de pagos');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const pagar = async (cuota: CuotaPaciente) => {
    if (!perfil || offlineUpdatedAt) return;
    // Sensitive action: confirm identity (biometrics or device PIN). Devices without hardware proceed.
    const auth = await authenticateWithBiometrics('Confirma tu identidad para generar el pago');
    if (!auth.success && !auth.error?.includes('sin hardware')) {
      Alert.alert('Autenticación requerida', 'No se generó el pago.');
      return;
    }
    setBusy(true);
    setQrError(null);
    try {
      const generated = await generarQrCuota(cuota.id, perfil.ciNit, `${perfil.nombres} ${perfil.apellidos}`);
      setQr(generated);
      hapticFeedback('success');
    } catch (e: any) {
      // The payment gateway can be unavailable: never pretend a charge exists.
      Alert.alert(
        'Pago QR no disponible',
        e.message?.includes('FORBIDDEN')
          ? 'Tu cuenta no tiene permiso para generar este cobro.'
          : 'No se pudo generar el QR en este momento. Intenta más tarde o paga en caja.'
      );
    } finally {
      setBusy(false);
    }
  };

  const verificar = async () => {
    if (!qr) return;
    setBusy(true);
    try {
      const recibo = await verificarPagoQr(qr.pagofacilTransactionId);
      if (recibo) {
        hapticFeedback('success');
        setQr(null);
        Alert.alert('Pago confirmado', `Recibo ${recibo.numeroRecibo}`);
        await load();
      }
    } catch (e: any) {
      setQrError('El pago aún no fue confirmado. Intenta nuevamente en unos instantes.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} testID="patient-cuotas-loading" />;

  const cuotasPendientes = cuotas.filter((c) => c.estado === 'PENDIENTE' || c.estado === 'VENCIDA');
  const cuotasPagadasCount = cuotas.filter((c) => c.estado === 'PAGADA').length;
  const totalPendienteBs = cuotasPendientes.reduce((acc, c) => acc + (Number(c.montoCuotaBs) || 0), 0);
  const totalPagadoBs = pagos.reduce((acc, p) => acc + (Number(p.montoTotalBs) || 0), 0);

  return (
    <ScrollView style={s.container} testID="patient-cuotas-tab">
      {offlineUpdatedAt ? (
        <View style={{ backgroundColor: '#FEF3C7', padding: 10, borderRadius: 8, marginBottom: 10 }} testID="offline-banner">
          <Text style={{ color: '#92400E', fontSize: 12, fontWeight: '600' }}>
            Modo Offline — Caché local · Última sync: {new Date(offlineUpdatedAt).toLocaleTimeString()}
          </Text>
        </View>
      ) : null}

      {error ? <Text style={s.error}>{error}</Text> : null}

      <View style={[s.card, { borderLeftWidth: 4, borderLeftColor: '#2563EB' }]} testID="account-summary-card">
        <Text style={s.h}>Estado de Cuenta</Text>
        <Text style={s.title}>Total Pendiente: Bs {totalPendienteBs.toFixed(2)}</Text>
        <Text style={[s.muted, { color: '#059669', fontWeight: '600', marginTop: 4 }]}>
          Total Pagado: Bs {totalPagadoBs.toFixed(2)}
        </Text>
        <Text style={s.muted}>
          Cuotas pendientes/vencidas: {cuotasPendientes.length} · Cuotas pagadas: {cuotasPagadasCount}
        </Text>
      </View>

      <Text style={s.h}>Mis cuotas</Text>
      {cuotas.length === 0 ? <Text style={s.muted}>No tienes cuotas registradas.</Text> : null}
      {cuotas.map((c) => (
        <View key={c.id} style={s.card} testID={`cuota-${c.id}`}>
          <Text style={s.title}>Cuota {c.numeroCuota} · Bs {c.montoCuotaBs}</Text>
          <Text style={s.muted}>Vence: {c.fechaVencimiento ?? '-'} · {c.estado}</Text>
          {c.estado === 'PENDIENTE' || c.estado === 'VENCIDA' ? (
            <>
              <TouchableOpacity
                style={[s.primary, offlineUpdatedAt ? { backgroundColor: '#9CA3AF' } : null]}
                disabled={busy || offlineUpdatedAt !== null}
                onPress={() => pagar(c)}
                testID={`pagar-${c.id}`}
              >
                <Text style={s.btnText}>Pagar con QR</Text>
              </TouchableOpacity>
              {offlineUpdatedAt ? (
                <Text style={s.muted}>El pago con QR requiere conexión a internet.</Text>
              ) : null}
            </>
          ) : null}
        </View>
      ))}

      <Text style={s.h}>Mis recibos</Text>
      {pagos.length === 0 ? <Text style={s.muted}>Sin pagos registrados.</Text> : null}
      {pagos.map((p) => (
        <View key={p.id} style={s.card}>
          <Text style={s.title}>{p.numeroRecibo} · Bs {p.montoTotalBs}</Text>
          <Text style={s.muted}>{p.concepto ?? ''} {p.fechaEmision ?? ''}</Text>
        </View>
      ))}

      <Modal visible={qr !== null} animationType="slide" onRequestClose={() => setQr(null)}>
        <View style={{ flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center' }} testID="qr-modal">
          <Text style={s.h}>Escanea para pagar</Text>
          {qr ? (
            <Image
              source={{ uri: `data:image/png;base64,${qr.qrImagenBase64}` }}
              style={{ width: 260, height: 260 }}
              testID="qr-image"
            />
          ) : null}
          {qr?.pagofacilTransactionId?.startsWith('MOCK-') ? (
            <Text style={s.muted} testID="qr-mock-notice">
              Modo demostrativo: este QR no es escaneable por bancos reales.
            </Text>
          ) : null}
          {qrError ? <Text style={s.error}>{qrError}</Text> : null}
          <TouchableOpacity style={[s.primary, { alignSelf: 'stretch' }]} disabled={busy} onPress={verificar} testID="qr-verify">
            <Text style={s.btnText}>Ya pagué, verificar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.danger, { alignSelf: 'stretch' }]} onPress={() => setQr(null)}>
            <Text style={s.btnText}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </ScrollView>
  );
};
