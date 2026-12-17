// Bundles the real extension with @airtable/blocks/base/ui replaced by an in-memory base, for headless screenshots.
import {build} from 'esbuild';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
await build({
    entryPoints: [path.join(here, 'harness.tsx')],
    bundle: true,
    outdir: path.join(here, 'out'),
    format: 'iife',
    jsx: 'automatic',
    loader: {'.css': 'css'},
    alias: {'@airtable/blocks/base/ui': path.join(here, 'stub-ui.ts')},
    define: {'process.env.NODE_ENV': '"production"'},
    logLevel: 'warning',
});
