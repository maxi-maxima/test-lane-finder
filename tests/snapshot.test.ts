import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { changedFilesFromGit, writeDemo } from "../src/snapshot.js";

const execFileAsync = promisify(execFile);

describe("writeDemo", () => {
  it("writes JSON and Markdown lane plans", async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), "test-lane-finder-"));

    const plan = await writeDemo(out);

    expect(plan.lanes.map((lane) => lane.command)).toContain("npm test -- --run");
    expect(plan.lanes.map((lane) => lane.command)).toContain("py -3 -m pytest");
    await expect(readFile(path.join(out, "test-lane-finder.json"), "utf8")).resolves.toContain("changedFiles");
    await expect(readFile(path.join(out, "test-lane-finder.md"), "utf8")).resolves.toContain("Recommended Lanes");
  });

  it("includes committed branch, tracked worktree, and untracked changes", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "test-lane-finder-git-"));
    await mkdir(path.join(root, "src"), { recursive: true });
    await execFileAsync("git", ["init", "--initial-branch=main"], { cwd: root });
    await writeFile(path.join(root, "src", "tracked.ts"), "export const value = 1;\n", "utf8");
    await execFileAsync("git", ["add", "."], { cwd: root });
    await execFileAsync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-m", "initial"], { cwd: root });
    const { stdout: base } = await execFileAsync("git", ["rev-parse", "HEAD"], { cwd: root });

    await writeFile(path.join(root, "src", "branch.ts"), "export const branch = true;\n", "utf8");
    await execFileAsync("git", ["add", "src/branch.ts"], { cwd: root });
    await execFileAsync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-m", "branch"], { cwd: root });
    await writeFile(path.join(root, "src", "tracked.ts"), "export const value = 2;\n", "utf8");
    await writeFile(path.join(root, "src", "untracked.ts"), "export const untracked = true;\n", "utf8");

    await expect(changedFilesFromGit(base.trim(), root)).resolves.toEqual([
      "src/branch.ts",
      "src/tracked.ts",
      "src/untracked.ts"
    ]);
  });
});
