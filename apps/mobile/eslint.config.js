// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const reportErrors = require('../../eslint.report-errors.mjs').default;

module.exports = defineConfig([
  expoConfig,
  reportErrors,
  {
    ignores: ['dist/*'],
  },
]);
