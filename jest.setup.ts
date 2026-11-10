// Jest setup file for Expo / React Native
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
