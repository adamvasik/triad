module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    '^@triad/config$': '<rootDir>/../config/src/index.ts',
    '^@triad/config/src/(.*)$': '<rootDir>/../config/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/src/tests/setupTests.ts', './jest.setup.js'],
  transform: {
    '^.+\\.(ts|tsx)$': [
      'ts-jest',
      {
        tsconfig: {
          // --- Compiler options from tsconfig.base.json
          target: "ES2021",
          module: "commonjs",
          lib: ["es2021", "dom"],
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
          moduleResolution: "node",
          resolveJsonModule: true,
          
          // --- Options required for React/Jest
          jsx: 'react-jsx',
          isolatedModules: true, // Recommended for ts-jest
        },
      },
    ],
  },
};