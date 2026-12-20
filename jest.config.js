/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>"],
  testMatch: [
    "<rootDir>/packages/**/*.test.ts",
    "<rootDir>/plugins/**/*.test.ts",
    "<rootDir>/tests/**/*.test.ts",
  ],
  testPathIgnorePatterns: ["/node_modules/", "/dist/", "/tests/e2e/"],
  moduleNameMapper: {
    "^@ai-dev-portal/plugin-ai-assistant$": "<rootDir>/plugins/ai-assistant/src",
    "^@ai-dev-portal/plugin-ai-assistant-backend$": "<rootDir>/plugins/ai-assistant-backend/src",
    "^@ai-dev-portal/plugin-autonomy$": "<rootDir>/plugins/autonomy/src",
    "^@ai-dev-portal/plugin-autonomy-backend$": "<rootDir>/plugins/autonomy-backend/src",
    "^@ai-dev-portal/plugin-dora-metrics$": "<rootDir>/plugins/dora-metrics/src",
    "^@ai-dev-portal/plugin-dora-metrics-backend$": "<rootDir>/plugins/dora-metrics-backend/src",
    "^@ai-dev-portal/plugin-cost-card$": "<rootDir>/plugins/cost-card/src",
    "^@ai-dev-portal/plugin-pipeline-status$": "<rootDir>/plugins/pipeline-status/src",
    "^@ai-dev-portal/plugin-pipeline-status-backend$": "<rootDir>/plugins/pipeline-status-backend/src"
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.json"
      }
    ]
  }
};
