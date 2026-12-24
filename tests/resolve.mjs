// Lets Node's own test runner read the app's TypeScript: it resolves the
// extensionless imports and the `@/` alias that the bundler normally handles.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith('@/') ? join(src, specifier.slice(2))
      : specifier.startsWith('.') && context.parentURL ? resolvePath(dirname(fileURLToPath(context.parentURL)), specifier)
      : null;
    if (base && existsSync(`${base}.ts`)) return next(pathToFileURL(`${base}.ts`).href, context);
    return next(specifier, context);
  },
});
