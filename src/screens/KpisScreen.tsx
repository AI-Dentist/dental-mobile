import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { fetchKpisFinancieros, fetchKpisAgendaStock, KpisFinancieros, KpisAgendaStockData } from '../kpis/kpisApi';

export const KpisScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [errorFinancieros, setErrorFinancieros] = useState<string | null>(null);
  const [errorAgendaStock, setErrorAgendaStock] = useState<string | null>(null);
  const [kpisFinancieros, setKpisFinancieros] = useState<KpisFinancieros | null>(null);
  const [kpisAgendaStock, setKpisAgendaStock] = useState<KpisAgendaStockData | null>(null);

  // Period defaults: current month
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const desde = `${yyyy}-${mm}-01`;
  const hasta = `${yyyy}-${mm}-${String(new Date(yyyy, today.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;
  const fechaInicioIso = `${desde}T00:00:00`;
  const fechaFinIso = `${hasta}T23:59:59`;

  const loadData = async () => {
    setLoading(true);
    setErrorFinancieros(null);
    setErrorAgendaStock(null);

    await Promise.allSettled([
      fetchKpisFinancieros(fechaInicioIso, fechaFinIso)
        .then((res) => setKpisFinancieros(res))
        .catch((err) => setErrorFinancieros(err.message || 'Error al cargar KPIs financieros')),
      fetchKpisAgendaStock(desde, hasta)
        .then((res) => setKpisAgendaStock(res))
        .catch((err) => setErrorAgendaStock(err.message || 'Error al cargar KPIs de agenda/stock')),
    ]);

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <ScrollView style={styles.container} testID="kpis-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Panel de KPIs Ejecutivos</Text>
        <Text style={styles.periodText}>Período: {desde} al {hasta}</Text>
      </View>

      {/* S2 Note: QR Caveat */}
      <View style={styles.qrCaveatBox} testID="qr-caveat">
        <Text style={styles.qrCaveatTitle}>Aviso de Pagos QR (S2)</Text>
        <Text style={styles.qrCaveatBody}>
          Los montos en QR (QR_PAGOFACIL) corresponden al valor nominal de la cuota/movimiento
          (en el ambiente demo de PagoFácil se cobra fraccionado /1000).
        </Text>
      </View>

      {loading ? (
        <View style={styles.loadingBox} testID="kpis-loading">
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.loadingText}>Cargando los 10 KPIs ejecutivos...</Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {/* KPI 1: Ingresos del período */}
          <View style={styles.card} testID="kpi-1-ingresos">
            <Text style={styles.cardIndex}>KPI 1 • MS1 GraphQL</Text>
            <Text style={styles.cardTitle}>Ingresos del período</Text>
            {errorFinancieros ? (
              <Text style={styles.cardError}>No disponible: {errorFinancieros}</Text>
            ) : kpisFinancieros ? (
              <>
                <Text style={styles.cardValue}>Bs. {Number(kpisFinancieros.ingresos.totalBs).toFixed(2)}</Text>
                <Text style={styles.cardMeta}>
                  {kpisFinancieros.ingresos.cantidadMovimientos} movimientos registrados
                </Text>
                <Text style={styles.cardSubMeta}>
                  Monto nominal QR: Bs. {Number(kpisFinancieros.ingresos.montoNominalQrBs).toFixed(2)}
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 2: Morosidad */}
          <View style={styles.card} testID="kpi-2-morosidad">
            <Text style={styles.cardIndex}>KPI 2 • MS1 GraphQL</Text>
            <Text style={styles.cardTitle}>Morosidad: cuotas vencidas</Text>
            {errorFinancieros ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisFinancieros ? (
              <>
                <Text style={styles.cardValue}>{kpisFinancieros.morosidad.porcentaje.toFixed(2)}%</Text>
                <Text style={styles.cardMeta}>
                  Monto vencido: Bs. {Number(kpisFinancieros.morosidad.montoVencidoBs).toFixed(2)}
                </Text>
                <Text style={styles.cardSubMeta}>
                  {kpisFinancieros.morosidad.cuotasVencidas} de {kpisFinancieros.morosidad.cuotasExigibles} cuotas exigibles
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 3: Pacientes más frecuentes */}
          <View style={styles.card} testID="kpi-3-pacientes">
            <Text style={styles.cardIndex}>KPI 3 • MS3 REST</Text>
            <Text style={styles.cardTitle}>Pacientes más frecuentes</Text>
            {errorAgendaStock ? (
              <Text style={styles.cardError}>No disponible: {errorAgendaStock}</Text>
            ) : kpisAgendaStock ? (
              <>
                <Text style={styles.cardValue}>{kpisAgendaStock.pacientesFrecuentes.length} pacientes</Text>
                <Text style={styles.cardMeta}>
                  {kpisAgendaStock.pacientesFrecuentes[0]
                    ? `Top: Paciente ${kpisAgendaStock.pacientesFrecuentes[0].pacienteId.slice(0, 8)}... (${kpisAgendaStock.pacientesFrecuentes[0].totalCitas} citas)`
                    : 'Sin citas en el período'}
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 4: Servicios más solicitados */}
          <View style={styles.card} testID="kpi-4-servicios">
            <Text style={styles.cardIndex}>KPI 4 • MS1 GraphQL</Text>
            <Text style={styles.cardTitle}>Servicios más solicitados</Text>
            {errorFinancieros ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisFinancieros ? (
              <>
                <Text style={styles.cardValue}>
                  {kpisFinancieros.serviciosMasSolicitados.length} servicios
                </Text>
                <Text style={styles.cardMeta}>
                  {kpisFinancieros.serviciosMasSolicitados[0]
                    ? `${kpisFinancieros.serviciosMasSolicitados[0].nombre} (${kpisFinancieros.serviciosMasSolicitados[0].cantidad} órdenes)`
                    : 'Sin órdenes de cobro'}
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 5: Tasa de inasistencia */}
          <View style={styles.card} testID="kpi-5-inasistencia">
            <Text style={styles.cardIndex}>KPI 5 • MS3 REST</Text>
            <Text style={styles.cardTitle}>Tasa de inasistencia</Text>
            {errorAgendaStock ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisAgendaStock ? (
              <>
                <Text style={styles.cardValue}>{kpisAgendaStock.inasistencia.porcentaje.toFixed(2)}%</Text>
                <Text style={styles.cardMeta}>
                  {kpisAgendaStock.inasistencia.noAsistio} ausencias de {kpisAgendaStock.inasistencia.citasEvaluadas} citas evaluadas
                </Text>
                <Text style={styles.cardSubMeta}>Observado real en base de datos</Text>
              </>
            ) : null}
          </View>

          {/* KPI 6: Horarios pico */}
          <View style={styles.card} testID="kpi-6-horarios">
            <Text style={styles.cardIndex}>KPI 6 • MS3 REST</Text>
            <Text style={styles.cardTitle}>Horarios pico</Text>
            {errorAgendaStock ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisAgendaStock ? (
              <>
                <Text style={styles.cardValue}>
                  {kpisAgendaStock.horariosPico.top.length > 0
                    ? `Día ${kpisAgendaStock.horariosPico.top[0].diaSemana} - ${kpisAgendaStock.horariosPico.top[0].hora}:00`
                    : 'Sin registros'}
                </Text>
                <Text style={styles.cardMeta}>
                  {kpisAgendaStock.horariosPico.top[0]
                    ? `${kpisAgendaStock.horariosPico.top[0].citas} citas agendadas`
                    : 'Sin demanda en el rango'}
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 7: Insumos críticos */}
          <View style={styles.card} testID="kpi-7-insumos">
            <Text style={styles.cardIndex}>KPI 7 • MS3 REST</Text>
            <Text style={styles.cardTitle}>Insumos críticos</Text>
            {errorAgendaStock ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisAgendaStock ? (
              <>
                <Text style={styles.cardValue}>
                  {kpisAgendaStock.insumosCriticos.filter((i) => i.bajoMinimo).length} bajo mínimo
                </Text>
                <Text style={styles.cardMeta}>
                  {kpisAgendaStock.insumosCriticos[0]
                    ? `${kpisAgendaStock.insumosCriticos[0].nombre}: ${kpisAgendaStock.insumosCriticos[0].stockActual} en stock`
                    : 'Inventario en niveles normales'}
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 8: Flujo de caja neto */}
          <View style={styles.card} testID="kpi-8-flujo">
            <Text style={styles.cardIndex}>KPI 8 • MS1 GraphQL</Text>
            <Text style={styles.cardTitle}>Flujo de caja neto</Text>
            {errorFinancieros ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisFinancieros ? (
              <>
                <Text style={styles.cardValue}>Bs. {Number(kpisFinancieros.flujoCaja.saldoNetoBs).toFixed(2)}</Text>
                <Text style={styles.cardMeta}>
                  Ingresos: Bs. {Number(kpisFinancieros.flujoCaja.totalIngresosBs).toFixed(2)} • Egresos: Bs. {Number(kpisFinancieros.flujoCaja.totalEgresosBs).toFixed(2)}
                </Text>
              </>
            ) : null}
          </View>

          {/* KPI 9: Cobranza por método */}
          <View style={styles.card} testID="kpi-9-cobranza">
            <Text style={styles.cardIndex}>KPI 9 • MS1 GraphQL</Text>
            <Text style={styles.cardTitle}>Cobranza por método</Text>
            {errorFinancieros ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisFinancieros ? (
              <>
                {kpisFinancieros.cobranzaPorMetodo.map((m) => (
                  <Text key={m.metodoPago} style={styles.cardSubMeta}>
                    • {m.metodoPago}: Bs. {Number(m.montoBs).toFixed(2)} ({m.porcentajeMonto.toFixed(1)}%)
                  </Text>
                ))}
              </>
            ) : null}
          </View>

          {/* KPI 10: Productividad por odontólogo */}
          <View style={styles.card} testID="kpi-10-productividad">
            <Text style={styles.cardIndex}>KPI 10 • MS3 REST</Text>
            <Text style={styles.cardTitle}>Productividad por odontólogo</Text>
            {errorAgendaStock ? (
              <Text style={styles.cardError}>No disponible</Text>
            ) : kpisAgendaStock ? (
              <>
                <Text style={styles.cardValue}>
                  {kpisAgendaStock.productividadOdontologos.length} evaluados
                </Text>
                <Text style={styles.cardMeta}>
                  {kpisAgendaStock.productividadOdontologos[0]
                    ? `Top: ${kpisAgendaStock.productividadOdontologos[0].tasaCompletadas.toFixed(1)}% completadas (${kpisAgendaStock.productividadOdontologos[0].citasCompletadas}/${kpisAgendaStock.productividadOdontologos[0].citasTotales})`
                    : 'Sin citas finalizadas'}
                </Text>
              </>
            ) : null}
          </View>
        </View>
      )}

      <TouchableOpacity style={styles.reloadBtn} onPress={loadData} testID="kpis-reload-btn">
        <Text style={styles.reloadBtnText}>Actualizar Datos</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    padding: 16,
  },
  header: {
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#111827',
  },
  periodText: {
    fontSize: 13,
    color: '#4B5563',
    marginTop: 2,
  },
  qrCaveatBox: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
  },
  qrCaveatTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#92400E',
    marginBottom: 2,
  },
  qrCaveatBody: {
    fontSize: 11,
    color: '#78350F',
    lineHeight: 15,
  },
  loadingBox: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: '#4B5563',
    fontSize: 14,
  },
  grid: {
    gap: 12,
    paddingBottom: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  cardIndex: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    textTransform: 'uppercase',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1F2937',
    marginTop: 2,
    marginBottom: 6,
  },
  cardValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#059669',
    marginBottom: 4,
  },
  cardMeta: {
    fontSize: 12,
    color: '#4B5563',
  },
  cardSubMeta: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  cardError: {
    fontSize: 12,
    color: '#DC2626',
    fontStyle: 'italic',
  },
  reloadBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 40,
  },
  reloadBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
});
