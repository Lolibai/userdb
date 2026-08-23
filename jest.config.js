/** @type {import('jest').Config} */
module.exports = {
  rootDir: 'src',
  testEnvironment: 'node',
  testRegex: '.*\.spec\.ts$',
  transform: { '^.+\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  setupFiles: ['<rootDir>/../test/jest.setup.ts'],
  clearMocks: true,
  restoreMocks: true,
  collectCoverageFrom: [
    '**/*.ts',
    '!**/*.spec.ts',
    // Migrations are DDL executed against a real database, not unit-testable.
    '!database/migrations/**',
  ],
  coverageDirectory: '../coverage',
  coverageReporters: ['text', 'lcov'],
  coverageThreshold: {
    global: { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
}
