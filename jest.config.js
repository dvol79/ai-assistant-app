/** @type {import('jest').Config} */
module.exports = {
  // node-пресет jest-expo: тесты покрывают чистую логику (сессии, клиент n8n, категории, время)
  // и не трогают нативные модули, поэтому эмуляция React Native не нужна
  preset: 'jest-expo/node',
  testMatch: ['<rootDir>/__tests__/**/*.test.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  clearMocks: true,
};
