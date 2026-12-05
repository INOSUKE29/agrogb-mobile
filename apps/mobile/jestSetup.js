import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

// Polyfill mínimo de WebSocket para Node 20 (GitHub Actions) onde @supabase/realtime-js exige global.WebSocket
if (typeof global.WebSocket === 'undefined') {
  global.WebSocket = class MockWebSocket {
    constructor() {
      this.readyState = 1;
    }
    send() {}
    close() {}
    addEventListener() {}
    removeEventListener() {}
  };
}

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

jest.mock('@react-native-community/netinfo', () => ({
  useNetInfo: () => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
  }),
  fetch: () => Promise.resolve({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
  }),
  addEventListener: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
