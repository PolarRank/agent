import type { CheckRun } from "./check-run.ts";
import type { Connection } from "./connection.ts";

/** Whose API key: a person's own, or a server's. */
export type Owner = `user:${string}` | `guild:${string}`;

/** A key nobody uses for this long is deleted. */
export const UNUSED_DAYS = 90;

export interface Env {
	/** The app's Ed25519 public key (hex), from General Information in the Developer Portal. */
	DISCORD_PUBLIC_KEY: string;
	/** 32 random bytes in hex. Seals the stored Polar Rank API keys. */
	KEY_ENCRYPTION_KEY: string;
	CONNECTIONS: DurableObjectNamespace<Connection>;
	CHECK_RUNS: DurableObjectNamespace<CheckRun>;
}
