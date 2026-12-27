// Both apps use this. It keeps errors from disappearing: see "Errors" in CLAUDE.md.
const message =
  "Nobody finds out about this error. Call report(error, 'doing what') from @/lib/report, or say why it is harmless in an eslint-disable comment.";

export default {
  files: ['src/**/*.{ts,tsx}'],
  // These are what `report` is made of.
  ignores: ['src/lib/report.ts', 'src/lib/error-queue.ts'],
  rules: {
    'no-restricted-syntax': [
      'error',
      { selector: "CatchClause:not(:has(CallExpression[callee.name='report']))", message },
      { selector: "CallExpression[callee.property.name='catch']:not(:has(CallExpression[callee.name='report']))", message },
    ],
    'no-console': ['error', { allow: ['log', 'info', 'debug'] }],
  },
};
