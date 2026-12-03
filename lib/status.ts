// Shared shape of GET /api/status. It reports WHERE each key lives, never its value.

export type KeyLocation = "env" | "vault" | "shroud" | "billed";

export type KeyStatus = {
  name: string;
  provider: string;
  usedFor: string;
  location: KeyLocation;
  /** True while the raw key is still in the app's environment (i.e. in .env). */
  rawKeyInEnv: boolean;
};

export type AppStatus = {
  /** 0 = .env, 1 = 1Claw vault, 2 = vault + Shroud */
  stage: 0 | 1 | 2;
  model: string;
  agentConfigured: boolean;
  keys: KeyStatus[];
  warnings: string[];
};
