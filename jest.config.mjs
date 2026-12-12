const threshold = 80;

export default {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/unit/**/*.test.mjs'],
  transform: {},
  coverageProvider: 'v8',
  collectCoverageFrom: [
    'js/calculator.js',
    'server/calculate.js',
    'server/index.js',
    'server/vercel-api.mjs',
    'server/week13-lean.mjs',
    'server/week11-{api,events,flags}.mjs',
    'shared/*.mjs',
    'api/*.mjs',
  ],
  coverageReporters: ['text', 'html', 'lcov', 'json-summary'],
  coverageThreshold: { global: {
    statements: threshold, branches: threshold, functions: threshold, lines: threshold,
  } },
};
