export * from "./types";
export * from "./docker";
export * from "./judge0";
export * from "./grade";
export * from "./semaphore";
export * from "./validate";

import type { Executor } from "./types";
import { DockerExecutor } from "./docker";
import { Judge0Executor } from "./judge0";

export function createExecutor(): Executor {
  return process.env.JUDGE_EXECUTOR === "judge0" ? new Judge0Executor() : new DockerExecutor();
}
