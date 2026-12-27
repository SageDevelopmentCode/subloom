import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

import reportErrors from '../../eslint.report-errors.mjs';

export default defineConfig([...nextVitals, ...nextTypescript, reportErrors, globalIgnores(['.next/**', 'next-env.d.ts'])]);
