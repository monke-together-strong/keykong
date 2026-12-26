import { afterAll } from "bun:test";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const resources = new DisposableStack();
afterAll(() => resources.dispose());

// Keep the developer's Key Kong settings out of every test, including source-only runs.
const directory = resources.use(mkdtempDisposableSync(join(tmpdir(), "keykong-build-")));
process.env.XDG_CONFIG_HOME = join(directory.path, "config");
const output = join(directory.path, "keykong");
let built = false;

// Share a build within this runner without replacing the packaged CLI or another run's binary.
export function testingCLI() {
  if (built) return output;

  const build = Bun.spawnSync(
    [process.execPath, join(root, "scripts/build.ts"), "--testing", "--outfile", output],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  if (build.exitCode !== 0) {
    throw new Error(`testing CLI build exited with status ${build.exitCode}`);
  }
  built = true;
  return output;
}
