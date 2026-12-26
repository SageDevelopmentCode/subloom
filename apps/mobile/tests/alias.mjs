// Lets Node find "@/..." imports the way Metro does.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('@/')) return next(specifier, context);
    return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
  },
});
