/** NestJS 12 ships ES modules only, so Jest runs in ESM mode (see the "test" script). */
export default {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/setup.mjs'],
  testRegex: String.raw`\.(e2e-)?spec\.ts$`,
  extensionsToTreatAsEsm: ['.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true }] },
  // Sources import "./x.js", as Node ESM requires; Jest has to find "./x.ts".
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  modulePathIgnorePatterns: ['<rootDir>/dist'],
};
