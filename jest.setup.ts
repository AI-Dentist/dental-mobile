// Jest setup file for Expo / React Native
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import '@testing-library/react-native';

// Mock expo-speech-recognition native module boundary
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));

// In-memory mock for expo-secure-store in test environments (prefixed with `mock`)
const mockSecureStoreMemory = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  getItemAsync: jest.fn(async (key: string) => {
    return mockSecureStoreMemory.get(key) || null;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
  isAvailableAsync: jest.fn(async () => true),
}));

// Default mock for expo-notifications so App.tsx configureNotifications() works in all suites
jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('mock-notif-id'),
  AndroidImportance: { MAX: 5 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));

// Default mock for expo-file-system/legacy so offlineCache works in all suites
const mockFsFiles = new Map<string, string>();
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///mock/docs/',
  cacheDirectory: 'file:///mock/cache/',
  downloadAsync: jest.fn(),
  readAsStringAsync: jest.fn(async (uri: string) => {
    const val = mockFsFiles.get(uri);
    if (val === undefined) throw new Error('File not found');
    return val;
  }),
  writeAsStringAsync: jest.fn(async (uri: string, content: string) => {
    mockFsFiles.set(uri, content);
  }),
  deleteAsync: jest.fn(async (uri: string) => {
    mockFsFiles.delete(uri);
  }),
}));
