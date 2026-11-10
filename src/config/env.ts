export interface AppConfig {
  apiGatewayUrl: string;
  keycloakIssuer: string;
  keycloakClientId: string;
  endpoints: {
    ms1Graphql: string;
    ms3Citas: string;
    ms3Kpis: string;
    reportExport: (reporteId: string, format: 'pdf' | 'xlsx') => string;
  };
}

const rawGatewayUrl =
  process.env.EXPO_PUBLIC_API_GATEWAY_URL || 'https://20-83-242-208.sslip.io';

// Normalize gateway URL (strip trailing slash)
const apiGatewayUrl = rawGatewayUrl.replace(/\/+$/, '');

export const config: AppConfig = {
  apiGatewayUrl,
  keycloakIssuer:
    process.env.EXPO_PUBLIC_KEYCLOAK_ISSUER ||
    'http://localhost:8080/realms/dental-erp',
  keycloakClientId:
    process.env.EXPO_PUBLIC_KEYCLOAK_CLIENT_ID || 'dental-mobile',
  endpoints: {
    ms1Graphql: `${apiGatewayUrl}/api/erp/graphql`,
    ms3Citas: `${apiGatewayUrl}/api/agendamiento/citas`,
    ms3Kpis: `${apiGatewayUrl}/api/agendamiento/kpis`,
    reportExport: (reporteId: string, format: 'pdf' | 'xlsx') =>
      `${apiGatewayUrl}/api/v1/reports/export/${encodeURIComponent(reporteId)}/${format}`,
  },
};
