# Autenticación y Barrera de Invalidación de Sesión (S3, S8)

Este documento describe la arquitectura de ciclo de vida de sesiones, autenticación OIDC/PKCE y la barrera de invalidación de sesión contra condiciones de carrera entre refrescos de tokens asíncronos y cierres o cambios de sesión.

## 1. Contexto y Problema Mitigado (Race Condition S3)

En arquitecturas móviles con tokens JWT y refresco asíncrono vía `refreshAsync` (expo-auth-session), puede presentarse una condición de carrera cuando:
1. Una petición autenticada recibe un error HTTP 401 (`Unauthorized`) o detecta expiración de access token.
2. Se inicia una llamada asíncrona a `refreshAccessToken()` con el `refreshToken` almacenado.
3. Mientras `refreshAsync` está en progreso (red lenta o diferida), el usuario ejecuta `performOidcLogout()` o `authManager.logout()`, eliminando los tokens en SecureStore y limpiando el estado a `isAuthenticated: false`.
4. El refresco asíncrono resuelve tardíamente. Si la función de refresco invoca incondicionalmente `setSession` con los nuevos tokens, la sesión previa es resucitada, guardando tokens caducos o el `idToken` previo en SecureStore, y reintentando peticiones sobre una sesión ya finalizada.
5. De forma análoga, si otro usuario inicia sesión mientras el refresco del usuario previo estaba pendiente, una resolución tardía podría sobrescribir la sesión del nuevo usuario.

## 2. Barrera de Invalidación de Sesión

Para garantizar que un refresco tardío nunca resucite una sesión cerrada, ni reintente peticiones obsoletas, ni sobrescriba una sesión diferente, se implementa una barrera coordinada entre `AuthManager`, `pkceAuth` y el cliente HTTP (`client.ts`):

### 2.1. Época de Sesión (`sessionEpoch`) en `AuthManager`
- `AuthManager` mantiene un contador monotónico `sessionEpoch` (`getSessionEpoch()`).
- Cada vez que se ejecuta `logout()` o se inicia una nueva sesión (`setSession` con usuario diferente o con bandera `newSession: true`), `sessionEpoch` se incrementa.
- La rotación ordinaria de tokens dentro de la misma sesión activa no incrementa `sessionEpoch`.
- `setSession` admite un parámetro `expectedEpoch`. Si se especifica y no coincide con el `sessionEpoch` actual, la invocación es rechazada (retorna `null`) y no altera SecureStore ni el estado.

### 2.2. Validación Previa y Posterior en `refreshAccessToken`
Al iniciar `refreshAccessToken()`:
- Se captura `sessionEpochAtStart = authManager.getSessionEpoch()`.
- Se captura `startingRefreshToken = stored.refreshToken`.

Al resolver `refreshAsync()`:
- Se consulta el estado actual de SecureStore (`latestStored`) y `currentEpoch = authManager.getSessionEpoch()`.
- Se evalúa la condición de validez:
  ```ts
  const isSessionValid =
    currentEpoch === sessionEpochAtStart &&
    latestStored !== null &&
    latestStored.refreshToken === startingRefreshToken;
  ```
- Si la condición no se cumple (por ejemplo, porque hubo logout, tokens borrados o cambio de usuario), el refresco es catalogado como obsoleto (`stale refresh`), se descarta inmediatamente, no se persiste ningún token en SecureStore y retorna `null`.

### 2.3. Protección en `apiFetch` (Client HTTP)
- Al recibir un 401, `apiFetch` registra el `initialEpoch` de la petición.
- Tras invocar `refreshToken()`, solo si `currentEpoch === initialEpoch` y el usuario continúa autenticado se procede al reintento de la petición.
- Si el usuario cerró sesión durante el refresco, no se ejecuta ningún reintento con la cabecera anterior y se lanza `ApiError(401)`.
- Si otra sesión diferente tomó el control, no se dispara el callback `triggerUnauthorized()` que desloguearía erróneamente al nuevo usuario.
