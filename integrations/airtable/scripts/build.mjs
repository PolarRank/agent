// A production bundle of the extension with the same bundler family the Airtable CLI uses (esbuild), to check that
// it builds and how big it is. `block release` and `block submit` do their own build when they upload.
import {build} from 'esbuild';

const result = await build({
    entryPoints: ['frontend/index.tsx'],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2021',
    jsx: 'automatic',
    loader: {'.css': 'css'},
    outdir: 'build',
    metafile: true,
    define: {'process.env.NODE_ENV': '"production"'},
});
for (const [file, out] of Object.entries(result.metafile.outputs)) console.log(`${file}  ${(out.bytes / 1024).toFixed(0)} KB`);
