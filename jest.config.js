module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov'],
  coveragePathIgnorePatterns: ['/node_modules/'],
  moduleNameMapper: {
    '^jimp$': '<rootDir>/node_modules/jimp/dist/commonjs/index.js',
    '^@jimp/core$': '<rootDir>/node_modules/@jimp/core/dist/commonjs/index.js'
  },
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  transformIgnorePatterns: ['<rootDir>/node_modules/'],
};
