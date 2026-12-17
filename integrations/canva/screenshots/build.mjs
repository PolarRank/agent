// Bundles the real app with the Canva SDK stubbed, using the same SWC + formatjs transform as the Canva build.
import { build } from "esbuild";
import { transform } from "@swc/core";
import { readFile } from "node:fs/promises";
import path from "node:path";

const here = path.dirname(new URL(import.meta.url).pathname);
const stub = path.join(here, "stubs/canva.ts");
const swc = {
  name: "swc-formatjs",
  setup(b) {
    b.onResolve({ filter: /^@canva\/(user|design|asset|platform|app-hooks)$/ }, () => ({ path: stub }));
    b.onResolve({ filter: /^styles\/components\.css$/ }, () => ({ path: "components", namespace: "styles" }));
    b.onLoad({ filter: /.*/, namespace: "styles" }, () => ({
      contents: `import ${JSON.stringify(path.join(here, "../styles/components.css"))}; export const scrollContainer = "scrollContainer";`,
      loader: "js",
      resolveDir: here,
    }));
    b.onLoad({ filter: /\/src\/.*\.tsx?$/ }, async (a) => {
      const out = await transform(await readFile(a.path, "utf8"), {
        filename: a.path,
        jsc: {
          parser: { syntax: "typescript", tsx: true },
          transform: { react: { runtime: "automatic" } },
          target: "es2021",
          experimental: { plugins: [["@swc/plugin-formatjs", { idInterpolationPattern: "[sha512:contenthash:base64:6]", ast: true }]] },
        },
      });
      return { contents: out.code, loader: "js" };
    });
  },
};
await build({
  entryPoints: [path.join(here, "harness.tsx")],
  bundle: true,
  outfile: path.join(here, "out/harness.js"),
  format: "iife",
  jsx: "automatic",
  loader: { ".css": "css", ".svg": "dataurl", ".woff2": "file", ".woff": "file" },
  define: { BACKEND_HOST: '"https://polarrank.ai"', "process.env.NODE_ENV": '"production"' },
  plugins: [swc],
  logLevel: "warning",
});
