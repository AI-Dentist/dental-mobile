import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Alert,
} from 'react-native';
import {
  fetchEntidadesReporte,
  generarReporteManual,
  EntidadReporte,
  ReporteGenerativoPayload,
} from '../api/adminApi';
import { config } from '../config/env';
import { authManager } from '../auth/AuthManager';
import {
  authenticateWithBiometrics,
  downloadAndShareReport,
  scheduleLocalNotification,
} from '../native/resources';

export interface ParsedRowsResult {
  rows: any[];
  parseError?: string | null;
}

export function extractReportRows(reporte: ReporteGenerativoPayload): ParsedRowsResult {
  if (Array.isArray(reporte.filas)) {
    return { rows: reporte.filas };
  }
  if (!reporte.filasJson || typeof reporte.filasJson !== 'string') {
    return { rows: [] };
  }
  const trimmed = reporte.filasJson.trim();
  if (!trimmed || trimmed === '[]') {
    return { rows: [] };
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return { rows: parsed };
    }
    return { rows: [], parseError: 'Formato de datos no compatible (se esperaba un array de filas)' };
  } catch {
    return { rows: [], parseError: 'Error al interpretar los datos del reporte (JSON inválido)' };
  }
}

export function getReportCellValue(row: any, colLabel: string, colIndex: number): string {
  if (row === null || row === undefined) {
    return '-';
  }
  let rawVal: any = undefined;
  if (Array.isArray(row)) {
    rawVal = row[colIndex];
  } else if (typeof row === 'object') {
    if (colLabel in row) {
      rawVal = row[colLabel];
    } else {
      const target = colLabel.toLowerCase().trim();
      for (const [k, v] of Object.entries(row)) {
        if (k.toLowerCase().trim() === target) {
          rawVal = v;
          break;
        }
      }
    }
  }

  if (rawVal === undefined || rawVal === null || rawVal === '') {
    return '-';
  }
  if (typeof rawVal === 'boolean') {
    return rawVal ? 'Sí' : 'No';
  }
  if (typeof rawVal === 'object') {
    return JSON.stringify(rawVal);
  }
  return String(rawVal);
}

export const ManualReportBuilder: React.FC = () => {
  const [loadingEntidades, setLoadingEntidades] = useState(true);
  const [entidades, setEntidades] = useState<EntidadReporte[]>([]);
  const [selectedEntidadKey, setSelectedEntidadKey] = useState<string>('');
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [estadoFilter, setEstadoFilter] = useState<string>('');
  const [fechaInicio, setFechaInicio] = useState<string>('');
  const [fechaFin, setFechaFin] = useState<string>('');

  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporteGenerado, setReporteGenerado] = useState<ReporteGenerativoPayload | null>(null);

  useEffect(() => {
    async function load() {
      setLoadingEntidades(true);
      setError(null);
      try {
        const data = await fetchEntidadesReporte();
        setEntidades(data);
        if (data.length > 0) {
          const first = data[0];
          setSelectedEntidadKey(first.clave);
          setSelectedColumns(first.columnas.map((c) => c.clave));
        }
      } catch (err: any) {
        setError(err.message || 'Error al cargar el catálogo de entidades de reporte');
      } finally {
        setLoadingEntidades(false);
      }
    }
    load();
  }, []);

  const activeEntidad = entidades.find((e) => e.clave === selectedEntidadKey);

  const handleSelectEntidad = (entidad: EntidadReporte) => {
    setSelectedEntidadKey(entidad.clave);
    setSelectedColumns(entidad.columnas.map((c) => c.clave));
    setEstadoFilter('');
    setFechaInicio('');
    setFechaFin('');
    setReporteGenerado(null);
  };

  const toggleColumn = (colKey: string) => {
    if (!activeEntidad) return;

    if (selectedColumns.includes(colKey)) {
      if (selectedColumns.length === 1) {
        Alert.alert('Atención', 'Debe seleccionar al menos una columna');
        return;
      }
      setSelectedColumns(selectedColumns.filter((c) => c !== colKey));
    } else {
      // Preserve entity column ordering
      const orderedKeys = activeEntidad.columnas.map((c) => c.clave);
      const nextSelection = [...selectedColumns, colKey].sort(
        (a, b) => orderedKeys.indexOf(a) - orderedKeys.indexOf(b)
      );
      setSelectedColumns(nextSelection);
    }
  };

  const handlePreview = async () => {
    if (!activeEntidad) return;
    if (selectedColumns.length === 0) {
      setError('Seleccione al menos una columna');
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const payload = await generarReporteManual({
        entidad: activeEntidad.clave,
        columnas: selectedColumns,
        estado: estadoFilter ? estadoFilter : undefined,
        fechaInicio: fechaInicio ? `${fechaInicio}T00:00:00` : undefined,
        fechaFin: fechaFin ? `${fechaFin}T23:59:59` : undefined,
      });
      setReporteGenerado(payload);
    } catch (err: any) {
      setError(err.message || 'Error al generar el reporte manual');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadAndShare = async (format: 'pdf' | 'xlsx') => {
    if (!reporteGenerado) return;

    // Biometric confirmation for sensitive export/share action (S5, S6)
    const bioResult = await authenticateWithBiometrics(
      `Confirme su identidad biométrica para exportar y compartir el reporte manual en formato ${format.toUpperCase()}`
    );
    if (!bioResult.success) {
      Alert.alert('Acción cancelada', bioResult.error || 'Confirmación biométrica requerida para exportar');
      return;
    }

    setDownloading(true);
    try {
      const exportUrl = config.endpoints.reportExport(reporteGenerado.reporteId, format);
      const filename = `${activeEntidad?.clave || 'reporte'}_${reporteGenerado.reporteId.slice(
        0,
        8
      )}.${format}`;
      const token = authManager.getState().accessToken;

      const res = await downloadAndShareReport(exportUrl, filename, token);
      if (res.success) {
        await scheduleLocalNotification(
          'Reporte Listo',
          `El reporte "${reporteGenerado.titulo}" en formato ${format.toUpperCase()} se descargó correctamente.`,
          1
        );
      } else {
        Alert.alert('Error', res.error || 'No se pudo descargar el archivo');
      }
    } finally {
      setDownloading(false);
    }
  };

  if (loadingEntidades) {
    return (
      <View style={styles.loadingBox} testID="builder-loading">
        <ActivityIndicator size="small" color="#2563EB" />
        <Text style={styles.loadingText}>Cargando entidades del constructor...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="manual-report-builder">
      <Text style={styles.sectionTitle}>Constructor Manual de Reportes (S1, S2)</Text>
      <Text style={styles.sectionSubtitle}>
        Seleccione una entidad, marque las columnas y aplique filtros soportados
      </Text>

      {/* 1. Entity Picker */}
      <Text style={styles.fieldLabel}>1. Entidad del Reporte:</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.entityScroll}>
        {entidades.map((ent) => {
          const isSelected = ent.clave === selectedEntidadKey;
          return (
            <TouchableOpacity
              key={ent.clave}
              style={[styles.entityChip, isSelected && styles.entityChipSelected]}
              onPress={() => handleSelectEntidad(ent)}
              testID={`entity-chip-${ent.clave}`}
            >
              <Text
                style={[styles.entityChipText, isSelected && styles.entityChipTextSelected]}
              >
                {ent.nombre} ({ent.origen})
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {activeEntidad ? (
        <View style={styles.builderBody}>
          {/* 2. Column Checkboxes (order preserved) */}
          <Text style={styles.fieldLabel}>
            2. Columnas ({selectedColumns.length} de {activeEntidad.columnas.length} seleccionadas):
          </Text>
          <View style={styles.columnsGrid}>
            {activeEntidad.columnas.map((col) => {
              const isChecked = selectedColumns.includes(col.clave);
              return (
                <TouchableOpacity
                  key={col.clave}
                  style={[styles.checkboxItem, isChecked && styles.checkboxItemChecked]}
                  onPress={() => toggleColumn(col.clave)}
                  testID={`col-check-${col.clave}`}
                >
                  <Text style={styles.checkboxIcon}>{isChecked ? '☑' : '☐'}</Text>
                  <Text style={styles.checkboxLabel}>
                    {col.etiqueta} <Text style={styles.colType}>({col.tipo})</Text>
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 3. Filters supported by entity */}
          {(activeEntidad.filtrosEstado.length > 0 || activeEntidad.filtroFecha) && (
            <View style={styles.filtersSection}>
              <Text style={styles.fieldLabel}>3. Filtros Soportados:</Text>

              {activeEntidad.filtrosEstado.length > 0 && (
                <View style={styles.filterRow}>
                  <Text style={styles.filterLabel}>Estado:</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <TouchableOpacity
                      style={[styles.estadoChip, !estadoFilter && styles.estadoChipSelected]}
                      onPress={() => setEstadoFilter('')}
                    >
                      <Text
                        style={[
                          styles.estadoChipText,
                          !estadoFilter && styles.estadoChipTextSelected,
                        ]}
                      >
                        TODOS
                      </Text>
                    </TouchableOpacity>
                    {activeEntidad.filtrosEstado.map((est) => {
                      const isEstSelected = estadoFilter === est;
                      return (
                        <TouchableOpacity
                          key={est}
                          style={[styles.estadoChip, isEstSelected && styles.estadoChipSelected]}
                          onPress={() => setEstadoFilter(est)}
                          testID={`estado-filter-${est}`}
                        >
                          <Text
                            style={[
                              styles.estadoChipText,
                              isEstSelected && styles.estadoChipTextSelected,
                            ]}
                          >
                            {est}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {activeEntidad.filtroFecha && (
                <View style={styles.dateRow}>
                  <View style={styles.dateCol}>
                    <Text style={styles.filterLabel}>Desde (YYYY-MM-DD):</Text>
                    <TextInput
                      style={styles.dateInput}
                      placeholder="2026-11-01"
                      value={fechaInicio}
                      onChangeText={setFechaInicio}
                      testID="date-inicio-input"
                    />
                  </View>
                  <View style={styles.dateCol}>
                    <Text style={styles.filterLabel}>Hasta (YYYY-MM-DD):</Text>
                    <TextInput
                      style={styles.dateInput}
                      placeholder="2026-11-30"
                      value={fechaFin}
                      onChangeText={setFechaFin}
                      testID="date-fin-input"
                    />
                  </View>
                </View>
              )}
            </View>
          )}

          {error ? <Text style={styles.errorText} testID="builder-error">{error}</Text> : null}

          {/* Action button: Previsualizar */}
          <TouchableOpacity
            style={styles.previewBtn}
            onPress={handlePreview}
            disabled={generating}
            testID="btn-previsualizar"
          >
            {generating ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.previewBtnText}>🔍 Previsualizar Reporte</Text>
            )}
          </TouchableOpacity>

          {/* Generated Preview & Export */}
          {reporteGenerado && (
            <View style={styles.previewResultCard} testID="manual-report-preview-card">
              <Text style={styles.previewResultTitle}>{reporteGenerado.titulo}</Text>
              <Text style={styles.previewMeta}>
                Columnas: {reporteGenerado.columnas.join(', ')}
              </Text>

              {/* S2 Notice: filasTruncadas cap at 500 rows */}
              {reporteGenerado.filasTruncadas && (
                <View style={styles.truncatedNotice} testID="filas-truncadas-notice">
                  <Text style={styles.truncatedNoticeText}>
                    ⚠️ Reporte limitado a 500 filas máximas para optimizar rendimiento.
                  </Text>
                </View>
              )}

              {/* Table Rows Preview in Selected Column-Label Order */}
              {(() => {
                const { rows, parseError } = extractReportRows(reporteGenerado);
                if (parseError) {
                  return (
                    <View style={styles.tableNoticeBox} testID="report-table-invalid">
                      <Text style={styles.invalidNoticeText}>⚠️ {parseError}</Text>
                    </View>
                  );
                }
                if (rows.length === 0) {
                  return (
                    <View style={styles.tableNoticeBox} testID="report-table-empty">
                      <Text style={styles.emptyNoticeText}>
                        Sin registros disponibles para los filtros seleccionados.
                      </Text>
                    </View>
                  );
                }
                return (
                  <View style={styles.tableContainer} testID="manual-report-table-container">
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={true}
                      style={styles.tableScroll}
                      testID="manual-report-table-scroll"
                    >
                      <View>
                        {/* Header Row */}
                        <View style={styles.tableHeaderRow}>
                          {reporteGenerado.columnas.map((col, idx) => (
                            <View key={`th-${idx}`} style={styles.tableHeaderCell}>
                              <Text style={styles.tableHeaderText} numberOfLines={1}>
                                {col}
                              </Text>
                            </View>
                          ))}
                        </View>
                        {/* Data Rows */}
                        {rows.map((row, rowIdx) => (
                          <View
                            key={`row-${rowIdx}`}
                            style={[
                              styles.tableDataRow,
                              rowIdx % 2 === 1 && styles.tableDataRowAlt,
                            ]}
                            testID={`report-row-${rowIdx}`}
                          >
                            {reporteGenerado.columnas.map((col, colIdx) => (
                              <View key={`cell-${rowIdx}-${colIdx}`} style={styles.tableDataCell}>
                                <Text style={styles.tableCellText} numberOfLines={2}>
                                  {getReportCellValue(row, col, colIdx)}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                  </View>
                );
              })()}

              <View style={styles.exportActionsRow}>
                <TouchableOpacity
                  style={[styles.exportBtn, styles.pdfBtn]}
                  onPress={() => handleDownloadAndShare('pdf')}
                  disabled={downloading}
                  testID="btn-export-pdf"
                >
                  <Text style={styles.exportBtnText}>📄 Exportar PDF</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.exportBtn, styles.excelBtn]}
                  onPress={() => handleDownloadAndShare('xlsx')}
                  disabled={downloading}
                  testID="btn-export-xlsx"
                >
                  <Text style={styles.exportBtnText}>📊 Exportar Excel (.xlsx)</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E3A8A',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 12,
  },
  loadingBox: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginTop: 10,
    marginBottom: 6,
  },
  entityScroll: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  entityChip: {
    backgroundColor: '#F3F4F6',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    marginRight: 8,
  },
  entityChipSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  entityChipText: {
    fontSize: 12,
    color: '#4B5563',
  },
  entityChipTextSelected: {
    color: '#2563EB',
    fontWeight: '700',
  },
  builderBody: {
    marginTop: 4,
  },
  columnsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  checkboxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  checkboxItemChecked: {
    backgroundColor: '#EEF2FF',
    borderColor: '#818CF8',
  },
  checkboxIcon: {
    fontSize: 14,
    color: '#4F46E5',
    marginRight: 5,
  },
  checkboxLabel: {
    fontSize: 12,
    color: '#374151',
  },
  colType: {
    fontSize: 10,
    color: '#9CA3AF',
  },
  filtersSection: {
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  filterRow: {
    marginBottom: 8,
  },
  filterLabel: {
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 4,
  },
  estadoChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 4,
    marginRight: 6,
  },
  estadoChipSelected: {
    backgroundColor: '#2563EB',
  },
  estadoChipText: {
    fontSize: 11,
    color: '#374151',
  },
  estadoChipTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  dateRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateCol: {
    flex: 1,
  },
  dateInput: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D1D5DB',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginVertical: 6,
  },
  previewBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 6,
  },
  previewBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  previewResultCard: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 8,
  },
  previewResultTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 4,
  },
  previewMeta: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 8,
  },
  truncatedNotice: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    marginBottom: 10,
  },
  truncatedNoticeText: {
    fontSize: 11,
    color: '#92400E',
  },
  exportActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  exportBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 6,
    alignItems: 'center',
  },
  pdfBtn: {
    backgroundColor: '#DC2626',
  },
  excelBtn: {
    backgroundColor: '#059669',
  },
  exportBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 12,
  },
  tableContainer: {
    marginVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  tableScroll: {
    flexGrow: 0,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  tableHeaderCell: {
    minWidth: 120,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  tableHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  tableDataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tableDataRowAlt: {
    backgroundColor: '#F8FAFC',
  },
  tableDataCell: {
    minWidth: 120,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
    justifyContent: 'center',
  },
  tableCellText: {
    fontSize: 12,
    color: '#334155',
  },
  tableNoticeBox: {
    padding: 14,
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginVertical: 10,
    alignItems: 'center',
  },
  emptyNoticeText: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
  },
  invalidNoticeText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
  },
});
