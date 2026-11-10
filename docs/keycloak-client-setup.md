# Keycloak OIDC Client Configuration

This document specifies the exact Keycloak realm and client configuration required for `dental-mobile` (Spec S3 of `odd/tasks/mobile-app.md`), for both local development and GCP production deployment in `platform-infrastructure`.

## 1. Client Identity & Properties

| Setting | Value | Rationale |
|---|---|---|
| **Realm** | `dental-erp` | Shared realm for dental ecosystem |
| **Client ID** | `dental-mobile` | Configured via `EXPO_PUBLIC_KEYCLOAK_CLIENT_ID` |
| **Client Type** | **Public** (OpenID Connect) | Mobile client cannot securely store client secrets |
| **Client Authentication** | `Off` | Public client |
| **Standard Flow (Auth Code)** | `Enabled` | Authorization Code Grant with PKCE |
| **Direct Access Grants** | `Disabled` (or dev only) | ROPC password grant is disallowed in production |
| **Implicit Flow** | `Disabled` | Deprecated and insecure |
| **Proof Key for Code Exchange (PKCE)** | `S256` | Mandatory PKCE code challenge method |

## 2. Redirect URIs & Web Origins

| Setting | Value | Description |
|---|---|---|
| **Valid Redirect URIs** | `dentalmobile://*` | Deep link custom scheme for development build & production APK |
| | `exp://*` | Expo Go / Metro local development tunnel if used |
| **Base URL** | `dentalmobile://auth` | Base deep link |
| **Post Logout Redirect URIs** | `dentalmobile://*` | Return URI after OIDC end-session logout |
| **Web Origins** | `+` (or `*` in development) | Cross-origin resource sharing |

## 3. Realm Roles & Token Mappings

The client must map realm access roles in the Access Token:
- `ADMIN`: Grants access to the Administrator view, executive KPIs, Reportes e IA, and Citas.
- `PACIENTE`: Grants access to the Patient navigation shell (viewing clinical history in Phase 2).
- When a user possesses **both** `ADMIN` and `PACIENTE` roles, the app enables the quick switch button `[Vista: Cliente] <-> [Vista: Administrador]`.

## 4. Local Development Keycloak Setup
If testing locally with Docker:
```bash
docker run -p 8080:8080 -e KEYCLOAK_ADMIN=admin -e KEYCLOAK_ADMIN_PASSWORD=admin quay.io/keycloak/keycloak:latest start-dev
```
1. Access `http://localhost:8080/admin`.
2. Create Realm: `dental-erp`.
3. Create Client: `dental-mobile` (Public, Standard Flow, PKCE S256).
4. Set Valid Redirect URIs: `dentalmobile://*`.
5. Create Roles: `ADMIN`, `PACIENTE`.
6. Assign roles to test users.
