# Dental Mobile (Fase 1)

Aplicación móvil desarrollada con React Native y Expo SDK 58 (TypeScript estricto) para la clínica dental inteligente, diseñada para los roles de **Administrador** y **Paciente**, comunicándose exclusivamente a través del API Gateway.

## Arquitectura y Protocolos (S1, S2)
- **API Gateway**: `https://20-83-242-208.sslip.io` (HTTPS obligatorio; Android bloquea HTTP cleartext por defecto).
- **MS1 ERP (GraphQL)**: Operaciones de negocio y mutación del agente IA generativo en `/api/erp/graphql`.
- **MS3 Agenda y Stock (REST)**: Endpoints REST en `/api/agendamiento/...` (MS3 no expone GraphQL).
- **Descarga de Reportes (REST)**: Descarga binaria de PDF y Excel en `/api/v1/reports/export/{reporteId}/{format}`.
- La tabla completa y métricas de consumo de protocolos se detallan en [docs/protocol-usage.md](docs/protocol-usage.md).

## Autenticación y Derivación de Vistas por Roles (S3, S4)
- **Keycloak OIDC**: Flujo Authorization Code con PKCE (`expo-auth-session`) y almacenamiento seguro de tokens en `expo-secure-store`.
- Inyección automática de cabecera `Authorization: Bearer <token>` en cada llamada y cierre de sesión automático ante respuestas 401.
- El conmutador rápido `[Vista: Cliente] <-> [Vista: Administrador]` está restringido por diseño (S4): **solo** se habilita si el token JWT autenticado contiene explícitamente ambos roles (`ADMIN` y `PACIENTE`).
- **Rol Paciente**: No existe aún en el backend. La interfaz implementa el cascarón de navegación con un estado explícito de `[Pendiente de Backend]`. Política S0: nunca se inventan endpoints ni se simulan datos en producción.

## Recursos Nativos Integrados (S5)
1. **Micrófono y Reconocimiento de Voz (`expo-speech-recognition`)**: Reconocimiento en `es-BO`/`es-ES` para consultas y generación de reportes por comando de voz.
2. **Biometría (`expo-local-authentication`)**: Huella / Face Unlock para desbloquear la sesión y autorizar operaciones sensibles.
3. **Cámara y Selector de Documentos (`expo-camera` + `expo-image-picker`)**: Captura y previsualización de documentos clínicos.
4. **Notificaciones Locales (`expo-notifications`)**: Alertas locales programadas para reportes finalizados y recordatorios de citas.
5. **Descarga y Share Sheet (`expo-file-system` + `expo-sharing`)**: Descarga directa de archivos PDF/XLSX compartibles nativamente.

## Pantallas del Administrador (S6)
- **KPIs**: Panel con los 10 KPIs ejecutivos (5 financieros de MS1 y 5 de agenda/stock de MS3), con nota aclaratoria para el cobro nominal QR (S2).
- **Reportes e IA**: Entrada de instrucciones escritas y por voz que ejecutan `ejecutarAgenteErp`, previsualización de tabla generada y descarga/compartición de reportes en PDF y Excel. Menú de constructor manual desactivado con etiqueta `[Pendiente de Backend]`.
- **Citas**: Listado desde MS3 `GET /api/agendamiento/citas` con probabilidad de inasistencia, nivel de riesgo ML (ALTO/MEDIO/BAJO), recomendaciones operativas y features imputadas (`edad`, `anticipacionReserva`).

---

## Instrucciones de Ejecución y Build

### 1. Variables de Entorno
Copia la plantilla de variables:
```bash
cp .env.example .env
```

### 2. Ejecución con Docker / Metro Dev Server
Para iniciar el servidor Metro mediante Docker Compose:
```bash
docker compose up --build
```
El servidor Metro quedará escuchando en el puerto `8081`.

### 3. Ejecución Local Directa
```bash
npm install
npm test
npm run typecheck
npx expo start
```

### 4. Instalación del Development Build en Teléfono Android Físico (S7)
Dado que el reconocimiento de voz nativo (`expo-speech-recognition`) y las capacidades de notificaciones remotas requieren código nativo compilado que no está presente en Expo Go estándar, se utiliza un **Development Build**.

Para generar e instalar directamente el APK de desarrollo en un teléfono Android físico conectado por USB con Depuración USB habilitada:

```bash
npx expo run:android --device
```

O para compilarlo e instalarlo mediante EAS CLI:
```bash
npx eas-cli build --profile development --platform android
```
Y una vez descargado el archivo `.apk` generado:
```bash
adb install -r <nombre-del-archivo>.apk
```
