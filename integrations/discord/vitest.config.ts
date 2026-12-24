import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { ENCRYPTION_KEY, PUBLIC_KEY } from "./test/keys.ts";

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: "./wrangler.jsonc" },
			miniflare: { bindings: { DISCORD_PUBLIC_KEY: PUBLIC_KEY, KEY_ENCRYPTION_KEY: ENCRYPTION_KEY } },
		}),
	],
});
