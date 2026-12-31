// Lets a Node test import the app's own TypeScript: resolves "@/…" and
// extensionless imports, and compiles each file on load. Pass `stubs` to
// replace a module (for example the Supabase client) with a test version.
import { registerHooks } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const SRC = join(process.cwd(), 'src');
const isFile = (p) => existsSync(p) && statSync(p).isFile();

export function useAppSource(stubs = {}) {
  registerHooks({
    resolve(spec, context, next) {
      if (stubs[spec]) return { url: pathToFileURL(resolve(stubs[spec])).href, shortCircuit: true };
      const parent = context.parentURL?.startsWith('file:') ? dirname(fileURLToPath(context.parentURL)) : null;
      const base = spec.startsWith('@/') ? join(SRC, spec.slice(2)) : spec.startsWith('.') && parent ? resolve(parent, spec) : null;
      const file = base && [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(isFile);
      return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(spec, context);
    },
    load(url, context, next) {
      if (!/\.tsx?$/.test(url)) return next(url, context);
      const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      });
      return { format: 'module', source: outputText, shortCircuit: true };
    },
  });
}
