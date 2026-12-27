import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

import reportErrors from '../../eslint.report-errors.mjs';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  reportErrors,
  // next/image keeps resized copies on the server. ID photos must not be copied anywhere.
  { rules: { '@next/next/no-img-element': 'off' } },
  globalIgnores(['.next/**', 'next-env.d.ts']),
]);
