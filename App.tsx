import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, StatusBar, Platform } from 'react-native';
import { authManager, AuthState } from './src/auth/AuthManager';
import { performOidcLogout, getKeycloakDiscovery } from './src/auth/pkceAuth';
import { config } from './src/config/env';
import { LoginScreen } from './src/screens/LoginScreen';
import { KpisScreen } from './src/screens/KpisScreen';
import { ReportesScreen } from './src/screens/ReportesScreen';
import { CitasScreen } from './src/screens/CitasScreen';
import { NativeToolsScreen } from './src/screens/NativeToolsScreen';
import { PatientHome } from './src/patient/PatientHome';
import { configureNotifications } from './src/native/resources';
import { AccessDeniedScreen } from './src/screens/AccessDeniedScreen';

export default function App() {
  const [authState, setAuthState] = useState<AuthState>(authManager.getState());
  const [activeTab, setActiveTab] = useState<'kpis' | 'reportes' | 'citas' | 'nativas'>('kpis');

  useEffect(() => {
    const unsubscribe = authManager.subscribe((state) => {
      setAuthState(state);
    });
    authManager.initialize();
    // Foreground handler, Android channel and POST_NOTIFICATIONS runtime permission (Android 13+).
    Promise.resolve()
      .then(() => configureNotifications())
      .catch(() => undefined);
    return () => unsubscribe();
  }, []);

  const discovery = getKeycloakDiscovery(config.keycloakIssuer);

  if (!authState.isAuthenticated) {
    return <LoginScreen />;
  }

  // Deny screen if user has no allowed views (e.g. CAJERO alone has allowedViews: [])
  if (authState.allowedViews.length === 0 || !authState.activeView) {
    return (
      <AccessDeniedScreen
        roles={authState.roles}
        username={authState.username}
      />
    );
  }

  // Active View derived strictly from token roles (S4)
  const isPatientView = authState.activeView === 'PACIENTE';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      {/* Top Bar with user info and Role Switcher (if both roles present in token) */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.appName}>Dental Mobile</Text>
          <Text style={styles.userText}>
            {authState.username} ({authState.roles.join(', ')})
          </Text>
        </View>

        <View style={styles.topRightActions}>
          {authState.canSwitchView ? (
            <TouchableOpacity
              style={styles.switchButton}
              onPress={() => authManager.toggleView()}
              testID="view-switch-btn"
            >
              <Text style={styles.switchButtonText}>
                {isPatientView ? '[Vista: Paciente]' : '[Vista: Admin]'} 🔁
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.viewBadge}>
              <Text style={styles.viewBadgeText}>
                {isPatientView ? 'Vista: Paciente' : 'Vista: Admin'}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => performOidcLogout(discovery)}
            testID="logout-btn"
          >
            <Text style={styles.logoutText}>Salir</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Body content based on active view */}
      <View style={styles.body}>
        {isPatientView ? (
          <PatientHome />
        ) : (
          <>
            {activeTab === 'kpis' && <KpisScreen />}
            {activeTab === 'reportes' && <ReportesScreen />}
            {activeTab === 'citas' && <CitasScreen />}
            {activeTab === 'nativas' && <NativeToolsScreen />}
          </>
        )}
      </View>

      {/* Admin Bottom Navigation Tabs */}
      {!isPatientView && (
        <View style={styles.tabBar} testID="admin-tab-bar">
          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'kpis' && styles.tabItemActive]}
            onPress={() => setActiveTab('kpis')}
            testID="tab-kpis"
          >
            <Text style={[styles.tabText, activeTab === 'kpis' && styles.tabTextActive]}>
              📊 KPIs
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'reportes' && styles.tabItemActive]}
            onPress={() => setActiveTab('reportes')}
            testID="tab-reportes"
          >
            <Text style={[styles.tabText, activeTab === 'reportes' && styles.tabTextActive]}>
              🤖 Reportes
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'citas' && styles.tabItemActive]}
            onPress={() => setActiveTab('citas')}
            testID="tab-citas"
          >
            <Text style={[styles.tabText, activeTab === 'citas' && styles.tabTextActive]}>
              📅 Citas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'nativas' && styles.tabItemActive]}
            onPress={() => setActiveTab('nativas')}
            testID="tab-nativas"
          >
            <Text style={[styles.tabText, activeTab === 'nativas' && styles.tabTextActive]}>
              📱 Nativas
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    // RN's SafeAreaView only insets on iOS; pad the Android status bar / camera cutout manually.
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  appName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E3A8A',
  },
  userText: {
    fontSize: 11,
    color: '#6B7280',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchButton: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  switchButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4338CA',
  },
  viewBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  viewBadgeText: {
    fontSize: 11,
    color: '#4B5563',
  },
  logoutButton: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  logoutText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingBottom: 6,
    paddingTop: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
  },
  tabItemActive: {
    borderTopWidth: 2,
    borderTopColor: '#2563EB',
  },
  tabText: {
    fontSize: 12,
    color: '#6B7280',
  },
  tabTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
});
