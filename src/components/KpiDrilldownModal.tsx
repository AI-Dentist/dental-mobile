import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { KpisFinancieros, KpisAgendaStockData } from '../kpis/kpisApi';

interface KpiDrilldownModalProps {
  visible: boolean;
  kpiIndex: number | null; // 1 to 10
  onClose: () => void;
  periodo: { desde: string; hasta: string };
  kpisFinancieros: KpisFinancieros | null;
  kpisAgendaStock: KpisAgendaStockData | null;
}

export const KpiDrilldownModal: React.FC<KpiDrilldownModalProps> = ({
  visible,
  kpiIndex,
  onClose,
  periodo,
  kpisFinancieros,
  kpisAgendaStock,
}) => {
  if (!visible || kpiIndex === null) return null;

  const renderDrilldownContent = () => {
    switch (kpiIndex) {
      case 1: {
        const ingresos = kpisFinancieros?.ingresos;
        const series = ingresos?.seriePorDia || [];
        const maxMonto = Math.max(...series.map((s) => Number(s.montoBs) || 0), 1);
        return (
          <View>
            <Text style={styles.metricBig}>
              Bs. {Number(ingresos?.totalBs || 0).toFixed(2)}
            </Text>
            <Text style={styles.metricMeta}>
              {ingresos?.cantidadMovimientos || 0} movimientos • Monto nominal QR: Bs.{' '}
              {Number(ingresos?.montoNominalQrBs || 0).toFixed(2)}
            </Text>

            {/* Visual Chart */}
            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Serie Diaria de Ingresos</Text>
              {series.length === 0 ? (
                <Text style={styles.emptyText}>Sin movimientos diarios en el período</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.chartScroll}>
                  <View style={styles.barsRow}>
                    {series.map((item, idx) => {
                      const heightPct = Math.max(10, Math.round(((Number(item.montoBs) || 0) / maxMonto) * 100));
                      return (
                        <View key={`ingreso-bar-${idx}`} style={styles.barCol}>
                          <Text style={styles.barValueText}>{Number(item.montoBs).toFixed(0)}</Text>
                          <View style={[styles.bar, { height: heightPct }]} />
                          <Text style={styles.barLabel}>{item.fecha.slice(5)}</Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              )}
            </View>

            {/* Backing Table */}
            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Tabla de Detalle Diario</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 1 }]}>Fecha</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Monto (Bs.)</Text>
              </View>
              {series.map((item, idx) => (
                <View key={`ingreso-row-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 1 }]}>{item.fecha}</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: '600' }]}>
                    Bs. {Number(item.montoBs).toFixed(2)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      case 2: {
        const morosidad = kpisFinancieros?.morosidad;
        const detalle = morosidad?.detalle || [];
        return (
          <View>
            <Text style={styles.metricBig}>{morosidad?.porcentaje?.toFixed(2) || '0.00'}%</Text>
            <Text style={styles.metricMeta}>
              Monto vencido: Bs. {Number(morosidad?.montoVencidoBs || 0).toFixed(2)} • {morosidad?.cuotasVencidas || 0} de {morosidad?.cuotasExigibles || 0} cuotas
            </Text>

            {/* Chart: Vencidas vs Exigibles Ratio */}
            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Proporción de Morosidad</Text>
              <View style={styles.ratioBarContainer}>
                <View
                  style={[
                    styles.ratioBarFill,
                    {
                      width: `${Math.min(100, morosidad?.porcentaje || 0)}%`,
                      backgroundColor: '#DC2626',
                    },
                  ]}
                />
              </View>
              <Text style={styles.chartCaption}>
                {morosidad?.cuotasVencidas || 0} cuotas vencidas ({morosidad?.porcentaje?.toFixed(1)}%) sobre {morosidad?.cuotasExigibles || 0} exigibles
              </Text>
            </View>

            {/* Backing Table */}
            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Cuotas Vencidas en el Período</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={true}>
                <View>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.th, { width: 140 }]}>Paciente</Text>
                    <Text style={[styles.th, { width: 70 }]}>Cuota #</Text>
                    <Text style={[styles.th, { width: 100, textAlign: 'right' }]}>Monto Bs.</Text>
                    <Text style={[styles.th, { width: 100 }]}>Vencimiento</Text>
                    <Text style={[styles.th, { width: 80, textAlign: 'right' }]}>Días Atraso</Text>
                  </View>
                  {detalle.length === 0 ? (
                    <Text style={styles.emptyText}>Sin cuotas vencidas registradas</Text>
                  ) : (
                    detalle.map((c, idx) => (
                      <View key={`cuota-row-${idx}`} style={styles.tableRow}>
                        <Text style={[styles.td, { width: 140 }]} numberOfLines={1}>
                          {c.pacienteNombre}
                        </Text>
                        <Text style={[styles.td, { width: 70 }]}>{c.numeroCuota}</Text>
                        <Text style={[styles.td, { width: 100, textAlign: 'right' }]}>
                          Bs. {Number(c.montoBs).toFixed(2)}
                        </Text>
                        <Text style={[styles.td, { width: 100 }]}>{c.fechaVencimiento}</Text>
                        <Text style={[styles.td, { width: 80, textAlign: 'right', color: '#DC2626', fontWeight: 'bold' }]}>
                          {c.diasAtraso} d
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>
            </View>
          </View>
        );
      }

      case 3: {
        const pacientes = kpisAgendaStock?.pacientesFrecuentes || [];
        const maxCitas = Math.max(...pacientes.map((p) => p.totalCitas), 1);
        return (
          <View>
            <Text style={styles.metricBig}>{pacientes.length} Pacientes</Text>
            <Text style={styles.metricMeta}>Ranking de pacientes con mayor concurrencia</Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Frecuencia por Paciente</Text>
              {pacientes.map((p, idx) => {
                const widthPct = Math.round((p.totalCitas / maxCitas) * 100);
                return (
                  <View key={`pac-bar-${idx}`} style={styles.horizontalBarRow}>
                    <Text style={styles.barRowLabel} numberOfLines={1}>
                      Paciente {p.pacienteId.slice(0, 8)}...
                    </Text>
                    <View style={styles.horizontalBarTrack}>
                      <View style={[styles.horizontalBarFill, { width: `${widthPct}%`, backgroundColor: '#2563EB' }]} />
                    </View>
                    <Text style={styles.barRowValue}>{p.totalCitas} citas</Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Pacientes Más Frecuentes</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 2 }]}>Paciente ID</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Total Citas</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Completadas</Text>
              </View>
              {pacientes.map((p, idx) => (
                <View key={`pac-row-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 2 }]} numberOfLines={1}>
                    {p.pacienteId}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold' }]}>
                    {p.totalCitas}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>
                    {p.completadas}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      case 4: {
        const servicios = kpisFinancieros?.serviciosMasSolicitados || [];
        const maxCant = Math.max(...servicios.map((s) => s.cantidad), 1);
        return (
          <View>
            <Text style={styles.metricBig}>{servicios.length} Servicios</Text>
            <Text style={styles.metricMeta}>Top 10 servicios con mayor demanda en el período</Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Demanda por Servicio</Text>
              {servicios.map((s, idx) => {
                const widthPct = Math.round((s.cantidad / maxCant) * 100);
                return (
                  <View key={`srv-bar-${idx}`} style={styles.horizontalBarRow}>
                    <Text style={styles.barRowLabel} numberOfLines={1}>
                      {s.nombre}
                    </Text>
                    <View style={styles.horizontalBarTrack}>
                      <View style={[styles.horizontalBarFill, { width: `${widthPct}%`, backgroundColor: '#059669' }]} />
                    </View>
                    <Text style={styles.barRowValue}>{s.cantidad} ord.</Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Servicios Solicitados</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 2 }]}>Servicio</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Cantidad</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Monto Bs.</Text>
              </View>
              {servicios.map((s, idx) => (
                <View key={`srv-row-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 2 }]} numberOfLines={1}>
                    {s.nombre}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold' }]}>
                    {s.cantidad}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>
                    Bs. {Number(s.montoBs).toFixed(2)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      case 5: {
        const inasistencia = kpisAgendaStock?.inasistencia;
        const detalle = inasistencia?.detalle || [];
        return (
          <View>
            <Text style={styles.metricBig}>{inasistencia?.porcentaje?.toFixed(2) || '0.00'}%</Text>
            <Text style={styles.metricMeta}>
              {inasistencia?.noAsistio || 0} inasistencias observadas de {inasistencia?.citasEvaluadas || 0} citas evaluadas
            </Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Tasa de Inasistencia Observada</Text>
              <View style={styles.ratioBarContainer}>
                <View
                  style={[
                    styles.ratioBarFill,
                    {
                      width: `${Math.min(100, inasistencia?.porcentaje || 0)}%`,
                      backgroundColor: '#DC2626',
                    },
                  ]}
                />
              </View>
              <Text style={styles.chartCaption}>
                Dato empírico registrado en MS3 (no estimación predictiva)
              </Text>
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Detalle de Citas con Inasistencia</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={true}>
                <View>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.th, { width: 120 }]}>Cita ID</Text>
                    <Text style={[styles.th, { width: 120 }]}>Paciente ID</Text>
                    <Text style={[styles.th, { width: 120 }]}>Odontólogo ID</Text>
                    <Text style={[styles.th, { width: 140 }]}>Fecha y Hora</Text>
                  </View>
                  {detalle.length === 0 ? (
                    <Text style={styles.emptyText}>Sin inasistencias registradas en el período</Text>
                  ) : (
                    detalle.map((d, idx) => (
                      <View key={`inassist-row-${idx}`} style={styles.tableRow}>
                        <Text style={[styles.td, { width: 120 }]} numberOfLines={1}>{d.citaId}</Text>
                        <Text style={[styles.td, { width: 120 }]} numberOfLines={1}>{d.pacienteId}</Text>
                        <Text style={[styles.td, { width: 120 }]} numberOfLines={1}>{d.odontologoId}</Text>
                        <Text style={[styles.td, { width: 140 }]}>{d.fechaHora}</Text>
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>
            </View>
          </View>
        );
      }

      case 6: {
        const top = kpisAgendaStock?.horariosPico?.top || [];
        const maxCitas = Math.max(...top.map((h) => h.citas), 1);
        const dias = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
        return (
          <View>
            <Text style={styles.metricBig}>{top.length} Franjas Pico</Text>
            <Text style={styles.metricMeta}>Horarios de mayor concentración de citas</Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Top Horarios Más Demandados</Text>
              {top.map((h, idx) => {
                const widthPct = Math.round((h.citas / maxCitas) * 100);
                return (
                  <View key={`pico-bar-${idx}`} style={styles.horizontalBarRow}>
                    <Text style={styles.barRowLabel} numberOfLines={1}>
                      {dias[h.diaSemana] || `Día ${h.diaSemana}`} {h.hora}:00
                    </Text>
                    <View style={styles.horizontalBarTrack}>
                      <View style={[styles.horizontalBarFill, { width: `${widthPct}%`, backgroundColor: '#8B5CF6' }]} />
                    </View>
                    <Text style={styles.barRowValue}>{h.citas} citas</Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Horarios Pico</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 2 }]}>Día</Text>
                <Text style={[styles.th, { flex: 1 }]}>Hora</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Citas</Text>
              </View>
              {top.map((h, idx) => (
                <View key={`pico-row-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 2 }]}>{dias[h.diaSemana] || `Día ${h.diaSemana}`}</Text>
                  <Text style={[styles.td, { flex: 1 }]}>{h.hora}:00</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold' }]}>{h.citas}</Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      case 7: {
        const insumos = kpisAgendaStock?.insumosCriticos || [];
        return (
          <View>
            <Text style={styles.metricBig}>
              {insumos.filter((i) => i.bajoMinimo).length} Bajo Mínimo
            </Text>
            <Text style={styles.metricMeta}>Insumos ordenados por criticidad de stock</Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Comparativa Stock Actual vs Mínimo</Text>
              {insumos.slice(0, 5).map((i, idx) => (
                <View key={`insumo-bar-${idx}`} style={styles.horizontalBarRow}>
                  <Text style={styles.barRowLabel} numberOfLines={1}>{i.nombre}</Text>
                  <View style={styles.horizontalBarTrack}>
                    <View
                      style={[
                        styles.horizontalBarFill,
                        {
                          width: `${Math.min(100, (i.stockActual / Math.max(i.stockMinimo, 1)) * 100)}%`,
                          backgroundColor: i.bajoMinimo ? '#DC2626' : '#10B981',
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.barRowValue}>{i.stockActual} / {i.stockMinimo}</Text>
                </View>
              ))}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Insumos Críticos</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={true}>
                <View>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.th, { width: 140 }]}>Insumo</Text>
                    <Text style={[styles.th, { width: 80, textAlign: 'right' }]}>Actual</Text>
                    <Text style={[styles.th, { width: 80, textAlign: 'right' }]}>Mínimo</Text>
                    <Text style={[styles.th, { width: 80, textAlign: 'right' }]}>Salidas</Text>
                    <Text style={[styles.th, { width: 90 }]}>Estado</Text>
                  </View>
                  {insumos.map((i, idx) => (
                    <View key={`insumo-row-${idx}`} style={styles.tableRow}>
                      <Text style={[styles.td, { width: 140 }]} numberOfLines={1}>{i.nombre}</Text>
                      <Text style={[styles.td, { width: 80, textAlign: 'right', fontWeight: 'bold' }]}>{i.stockActual}</Text>
                      <Text style={[styles.td, { width: 80, textAlign: 'right' }]}>{i.stockMinimo}</Text>
                      <Text style={[styles.td, { width: 80, textAlign: 'right' }]}>{i.salidasPeriodo}</Text>
                      <Text style={[styles.td, { width: 90, color: i.bajoMinimo ? '#DC2626' : '#059669', fontWeight: '600' }]}>
                        {i.bajoMinimo ? 'BAJO MÍN' : 'NORMAL'}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </View>
        );
      }

      case 8: {
        const flujo = kpisFinancieros?.flujoCaja;
        const series = flujo?.seriePorDia || [];
        return (
          <View>
            <Text style={styles.metricBig}>
              Bs. {Number(flujo?.saldoNetoBs || 0).toFixed(2)}
            </Text>
            <Text style={styles.metricMeta}>
              Ingresos: Bs. {Number(flujo?.totalIngresosBs || 0).toFixed(2)} • Egresos: Bs. {Number(flujo?.totalEgresosBs || 0).toFixed(2)}
            </Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Saldo Neto por Día</Text>
              {series.length === 0 ? (
                <Text style={styles.emptyText}>Sin movimientos de flujo en el período</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.chartScroll}>
                  <View style={styles.barsRow}>
                    {series.map((item, idx) => {
                      const saldo = Number(item.saldoBs) || 0;
                      return (
                        <View key={`flujo-bar-${idx}`} style={styles.barCol}>
                          <Text style={styles.barValueText}>{saldo.toFixed(0)}</Text>
                          <View
                            style={[
                              styles.bar,
                              {
                                height: 50,
                                backgroundColor: saldo >= 0 ? '#059669' : '#DC2626',
                              },
                            ]}
                          />
                          <Text style={styles.barLabel}>{item.fecha.slice(5)}</Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              )}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Flujo de Caja por Día</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 1 }]}>Fecha</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Ingresos</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Egresos</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Saldo</Text>
              </View>
              {series.map((item, idx) => (
                <View key={`flujo-row-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 1 }]}>{item.fecha}</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>
                    {Number(item.ingresosBs).toFixed(2)}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>
                    {Number(item.egresosBs).toFixed(2)}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold' }]}>
                    {Number(item.saldoBs).toFixed(2)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      case 9: {
        const metodos = kpisFinancieros?.cobranzaPorMetodo || [];
        return (
          <View>
            <Text style={styles.metricBig}>
              Bs. {metodos.reduce((sum, m) => sum + Number(m.montoBs || 0), 0).toFixed(2)}
            </Text>
            <Text style={styles.metricMeta}>Distribución de cobranzas por método de pago</Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Porcentaje de Cobranza por Método</Text>
              {metodos.map((m) => (
                <View key={`metodo-bar-${m.metodoPago}`} style={styles.horizontalBarRow}>
                  <Text style={styles.barRowLabel}>{m.metodoPago}</Text>
                  <View style={styles.horizontalBarTrack}>
                    <View
                      style={[
                        styles.horizontalBarFill,
                        {
                          width: `${Math.min(100, m.porcentajeMonto)}%`,
                          backgroundColor:
                            m.metodoPago === 'EFECTIVO'
                              ? '#059669'
                              : m.metodoPago === 'QR_PAGOFACIL'
                              ? '#D97706'
                              : '#2563EB',
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.barRowValue}>{m.porcentajeMonto.toFixed(1)}%</Text>
                </View>
              ))}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Cobranza por Método</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 2 }]}>Método</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Cant.</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Monto Bs.</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>% Total</Text>
              </View>
              {metodos.map((m) => (
                <View key={`metodo-row-${m.metodoPago}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 2 }]}>{m.metodoPago}</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>{m.cantidad}</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold' }]}>
                    Bs. {Number(m.montoBs).toFixed(2)}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>
                    {m.porcentajeMonto.toFixed(1)}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      case 10: {
        const odontologos = kpisAgendaStock?.productividadOdontologos || [];
        return (
          <View>
            <Text style={styles.metricBig}>{odontologos.length} Odontólogos</Text>
            <Text style={styles.metricMeta}>Tasa de citas completadas sobre totales</Text>

            <View style={styles.chartBox} testID="drilldown-chart">
              <Text style={styles.chartTitle}>📊 Tasa de Cumplimiento por Profesional</Text>
              {odontologos.map((o, idx) => (
                <View key={`odo-bar-${idx}`} style={styles.horizontalBarRow}>
                  <Text style={styles.barRowLabel} numberOfLines={1}>
                    Odontólogo {o.odontologoId.slice(0, 8)}...
                  </Text>
                  <View style={styles.horizontalBarTrack}>
                    <View
                      style={[
                        styles.horizontalBarFill,
                        { width: `${Math.min(100, o.tasaCompletadas)}%`, backgroundColor: '#4F46E5' },
                      ]}
                    />
                  </View>
                  <Text style={styles.barRowValue}>{o.tasaCompletadas.toFixed(1)}%</Text>
                </View>
              ))}
            </View>

            <View style={styles.tableBox} testID="drilldown-table">
              <Text style={styles.tableTitle}>📋 Backing Table: Productividad</Text>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 2 }]}>Odontólogo ID</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Totales</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Completadas</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>% Tasa</Text>
              </View>
              {odontologos.map((o, idx) => (
                <View key={`odo-row-${idx}`} style={styles.tableRow}>
                  <Text style={[styles.td, { flex: 2 }]} numberOfLines={1}>
                    {o.odontologoId}
                  </Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>{o.citasTotales}</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>{o.citasCompletadas}</Text>
                  <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold' }]}>
                    {o.tasaCompletadas.toFixed(1)}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );
      }

      default:
        return null;
    }
  };

  const getKpiTitle = () => {
    switch (kpiIndex) {
      case 1:
        return 'KPI 1 • Ingresos del período (Bs)';
      case 2:
        return 'KPI 2 • Morosidad: cuotas vencidas (% y Bs)';
      case 3:
        return 'KPI 3 • Pacientes más frecuentes (ranking)';
      case 4:
        return 'KPI 4 • Servicios más solicitados';
      case 5:
        return 'KPI 5 • Tasa de inasistencia (%)';
      case 6:
        return 'KPI 6 • Horarios pico';
      case 7:
        return 'KPI 7 • Insumos críticos (bajo mínimo)';
      case 8:
        return 'KPI 8 • Flujo de caja neto';
      case 9:
        return 'KPI 9 • Cobranza por método';
      case 10:
        return 'KPI 10 • Productividad por odontólogo';
      default:
        return 'Detalle de KPI';
    }
  };

  const getKpiSource = () => {
    return [1, 2, 4, 8, 9].includes(kpiIndex) ? 'MS1 GraphQL' : 'MS3 REST';
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} testID="kpi-drilldown-modal">
      <View style={styles.modalContainer}>
        {/* Header */}
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} testID="close-drilldown-btn">
            <Text style={styles.closeBtnText}>← Volver</Text>
          </TouchableOpacity>
          <View style={styles.headerTitles}>
            <Text style={styles.drilldownSourceBadge}>{getKpiSource()}</Text>
            <Text style={styles.drilldownTitle} testID="drilldown-title">{getKpiTitle()}</Text>
            <Text style={styles.drilldownPeriod} testID="drilldown-period">
              Período: {periodo.desde} al {periodo.hasta}
            </Text>
          </View>
        </View>

        {/* Scrollable Content */}
        <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
          {renderDrilldownContent()}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  closeBtn: {
    marginBottom: 8,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 6,
  },
  closeBtnText: {
    color: '#2563EB',
    fontWeight: '700',
    fontSize: 13,
  },
  headerTitles: {
    marginTop: 2,
  },
  drilldownSourceBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2563EB',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  drilldownTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  drilldownPeriod: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  metricBig: {
    fontSize: 28,
    fontWeight: '800',
    color: '#059669',
    marginBottom: 4,
  },
  metricMeta: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 16,
  },
  chartBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 12,
  },
  chartScroll: {
    paddingVertical: 8,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    height: 120,
    paddingBottom: 20,
  },
  barCol: {
    alignItems: 'center',
    width: 44,
  },
  barValueText: {
    fontSize: 9,
    color: '#64748B',
    marginBottom: 2,
  },
  bar: {
    width: 24,
    backgroundColor: '#2563EB',
    borderRadius: 4,
  },
  barLabel: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 4,
  },
  horizontalBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  barRowLabel: {
    width: 110,
    fontSize: 11,
    color: '#334155',
  },
  horizontalBarTrack: {
    flex: 1,
    height: 12,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    overflow: 'hidden',
  },
  horizontalBarFill: {
    height: '100%',
    borderRadius: 6,
  },
  barRowValue: {
    width: 55,
    fontSize: 10,
    color: '#64748B',
    textAlign: 'right',
  },
  ratioBarContainer: {
    height: 16,
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    overflow: 'hidden',
    marginVertical: 8,
  },
  ratioBarFill: {
    height: '100%',
    borderRadius: 8,
  },
  chartCaption: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
  },
  tableBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
  },
  tableTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 10,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  th: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  td: {
    fontSize: 11,
    color: '#334155',
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
    paddingVertical: 10,
  },
});
