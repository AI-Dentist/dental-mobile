# Protocol Usage

This document records the protocol split for the `dental-mobile` application in accordance with specs S1 and S2 of `odd/tasks/mobile-app.md` and `odd/tasks/report-builder.md`.

## Architectural Principle
- **MS1 ERP**: All business data, report builder catalog, report generation, and generative AI agent operations are consumed exclusively via GraphQL at `/api/erp/graphql`.
- **MS3 Agenda & Stock**: All appointment, schedule and inventory data are consumed via REST at `/api/agendamiento/...` (MS3 exposes no GraphQL endpoints).
- **Report File Downloads**: Exported binary files (PDF/XLSX) are downloaded via REST at `/api/v1/reports/export/{reporteId}/{format}` and shared via native share sheet.
- **Microservices 2 & 3 GraphQL Notice**: MS2 and MS3 have no GraphQL endpoints. Never invoke `/api/expediente/graphql` or `/api/agendamiento/graphql`.

## Operations Table

| Operation | Target Service | Path / Endpoint | Protocol | Auth Required | Purpose / Screen |
|---|---|---|---|---|---|
| `obtenerKpisFinancieros` | MS1 ERP | `/api/erp/graphql` | GraphQL (Query) | Yes (`ADMIN`) | KPIs Screen: Financial cards & series (Ingresos, Morosidad, Servicios, Flujo, Cobranza) |
| `ejecutarAgenteErp` | MS1 ERP | `/api/erp/graphql` | GraphQL (Mutation) | Yes (`ADMIN`) | Reportes e IA: Text and voice prompt execution |
| `listarEntidadesReporte` | MS1 ERP | `/api/erp/graphql` | GraphQL (Query) | Yes (`ADMIN`) | Reportes (Constructor Manual): Catálogo de entidades, columnas tipadas y filtros soportados |
| `generarReporteManual` | MS1 ERP | `/api/erp/graphql` | GraphQL (Mutation) | Yes (`ADMIN`) | Reportes (Constructor Manual): Generación con límite de 500 filas y previsualización de datos |
| `GET /api/agendamiento/kpis` | MS3 Agenda | `/api/agendamiento/kpis` | REST (GET) | Yes (`ADMIN`) | KPIs Screen: Agenda/Stock cards (Inasistencia, Pacientes frecuentes, Horarios pico, Insumos, Productividad) |
| `GET /api/agendamiento/citas` | MS3 Agenda | `/api/agendamiento/citas` | REST (GET) | Yes (`ADMIN`, `ODONTOLOGO`, `RECEPCIONISTA`) | Citas Screen: Appointment list with ML no-show risk & imputed features |
| `GET /api/v1/reports/export/{reporteId}/{format}` | Report Gateway | `/api/v1/reports/export/{reporteId}/{format}` | REST (GET) | Yes (`ADMIN`) | Reportes e IA / Manual: Download PDF or XLSX binary file to device storage & share |

## Metrics Summary
- **Business Reads/Mutations in MS1**: 100% GraphQL (`4 / 4`).
- **MS3 Operations**: 100% REST (`2 / 2`), as MS3 does not support GraphQL.
- **Binary/Stream Operations**: 100% REST (`1 / 1`), as standard for binary payloads.
