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
