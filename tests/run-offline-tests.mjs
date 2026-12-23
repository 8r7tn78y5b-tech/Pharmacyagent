import { spawnSync } from "node:child_process";
import path from "node:path";

const testDir = import.meta.dirname;
const tests = [
  "public-smoke.mjs",
  "offline-smoke.mjs",
  "spreadsheet-test.mjs",
  "pocket-gromacs-parser-test.mjs",
  "admet-hdock-haddock-parser-test.mjs",
];

let failed = 0;
for (const test of tests) {
  console.log(`\n=== ${test} ===`);
  const result = spawnSync(process.execPath, [path.join(testDir, test)], {
    cwd: path.resolve(testDir, ".."),
    stdio: "inherit",
  });
  if (result.status !== 0) failed += 1;
}

if (failed > 0) {
  console.error(`\n离线验收失败：${failed} 个测试文件未通过。`);
  process.exit(1);
}

console.log("\n全部离线验收通过。");
