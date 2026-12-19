import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const names = ["aeo-page-review", "backlink-brief", "citation-gap", "polarrank"];
const files = names.map(name => `skills/${name}/SKILL.md`);
test("all plugin variants ship the same reviewed public skills", () => {
  for (const root of [".", "plugins/polarrank", "claude/polarrank"]) {
    assert.deepEqual(readdirSync(root + "/skills").sort(), names);
    for (const [i, path] of files.entries()) {
      const skill = readFileSync(root + "/" + path, "utf8");
      assert.equal(skill, readFileSync(path, "utf8"));
      assert.ok(skill.startsWith(`---\nname: ${names[i]}\ndescription: `));
      assert.doesNotMatch(skill, /rp_live_|BEGIN PRIVATE KEY/);
    }
  }
});
test("npm archive ships only the reviewed instructions and metadata", () => {
  const [pack] = JSON.parse(execFileSync("npm", ["pack", "--json", "--dry-run", "--ignore-scripts"]));
  assert.deepEqual(pack.files.map(f => f.path).sort(), ["LICENSE","README.md","package.json",...files].sort());
});
