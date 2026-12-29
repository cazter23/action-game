import { spawn, spawnSync } from "node:child_process";
import {
  closeSync,
  constants,
  existsSync,
  ftruncateSync,
  openSync,
  readFileSync,
  writeSync,
} from "node:fs";
import { availableParallelism } from "node:os";

const [job, ...args] = process.argv.slice(2);
const targeted =
  job === "test" &&
  args.length > 0 &&
  args.length <= 4 &&
  args.every((arg) => arg.endsWith(".test.ts") && existsSync(arg));
const linux = process.platform === "linux";
const heavy = job !== "typecheck" && !targeted;

const commands = {
  typecheck: ["tsc", "--noEmit"],
  lint: ["biome", "check", "."],
  test: ["vitest", "run", ...(!targeted ? ["--exclude", "**/*.slow.test.ts"] : []), ...args],
  "test:full": ["vitest", "run", ...args],
  build: ["vite", "build"],
};
const plans = new Map([
  ["check:fast", ["typecheck", "lint", "test", "build"]],
  ["check:full", ["typecheck", "lint", "test:full", "build"]],
]);

// A single open file description owns the whole plan. Children inherit it so
// a killed wrapper cannot release the lock while its worker is still running.
// The kernel drops stale locks immediately. Never unlink the shared inode.
function acquire() {
  const path = "/tmp/action-game-heavy.lock";
  const fd = openSync(path, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
  const lock = spawnSync("flock", ["-n", "3"], { stdio: ["ignore", "inherit", "inherit", fd] });
  if (lock.error) throw lock.error;
  if (lock.status !== 0) {
    console.error("Heavy job already running:", readFileSync(path, "utf8").trim());
    process.exit(1);
  }
  ftruncateSync(fd);
  writeSync(fd, `PID ${process.pid} (${job})\n`);
  return fd;
}
const lock = linux && heavy ? acquire() : undefined;
function run(step) {
  const command = commands[step];
  const kib = linux
    ? Number(/MemAvailable:\s+(\d+)/.exec(readFileSync("/proc/meminfo", "utf8"))?.[1])
    : Infinity;
  const low = kib < 2 * 1024 * 1024;
  const workers = low ? 1 : Math.min(availableParallelism(), process.env.CI ? 4 : 2);
  const [bin, ...params] = linux && heavy ? ["nice", "-n", "10", ...command] : command;
  console.log(
    `[guard] ${step} · ${workers} worker cap · ${lock === undefined ? "light" : "locked"}`,
  );
  const child = spawn(bin, params, {
    stdio: lock === undefined ? "inherit" : ["inherit", "inherit", "inherit", lock],
    env: {
      ...process.env,
      NODE_OPTIONS: `--max-old-space-size=${step === "build" ? 2048 : 1536}`,
      LOW_MEMORY: low ? "1" : "0",
      RAYON_NUM_THREADS: String(workers),
      GOMAXPROCS: String(workers),
    },
  });
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
}
try {
  for (const step of plans.get(job) ?? [job]) {
    const status = await run(step);
    if (status !== 0) {
      process.exitCode = status;
      break;
    }
  }
} finally {
  if (lock !== undefined) closeSync(lock);
}
