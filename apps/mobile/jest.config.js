module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns: [
    'node_modules/(?!(?:\\.pnpm/[^/]+/node_modules/)?((jest-)?react-native|@react-native(-community)?|@react-native/js-polyfills|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|uuid))',
  ],
  moduleNameMapper: {
    '^@agrogb/types$': '<rootDir>/../../packages/types/index.js',
    '^@agrogb/shared$': '<rootDir>/../../packages/shared/index.js',
    '^@agrogb/ui$': '<rootDir>/../../packages/ui/index.js',
  },
  setupFiles: ['<rootDir>/jestSetup.js'],
  setupFilesAfterEnv: ['@testing-library/jest-native/extend-expect'],
};
