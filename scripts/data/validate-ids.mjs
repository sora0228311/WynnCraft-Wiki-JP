import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { makeId, validateIntegrity, compareSnapshots } from "./id-integrity.mjs";

const types = JSON.parse(readFileSync(new URL("../../data/dataset-types.json", import.meta.url), "utf8")).types.map(x => x.key);
function loadDirectory(dir) {
  const root = resolve(dir);
  if (!statSync(root).isDirectory()) throw Error("データセット専用フォルダを指定してください");
  return readdirSync(root, {withFileTypes:true})
    .filter(e => e.isFile() && e.name.endsWith(".json"))
    .sort((a,b) => a.name.localeCompare(b.name))
    .map(e => JSON.parse(readFileSync(join(root,e.name),"utf8")));
}
try {
  const [command, ...args] = process.argv.slice(2);
  if (command === "generate" && args.length === 1) {
    console.log(makeId(args[0],randomUUID(),types));
  } else if (command === "validate" && (args.length === 1 || (args.length === 2 && args[1] === "--all"))) {
    const result = validateIntegrity(loadDirectory(args[0]),types,{requireAllTypes:args[1]==="--all"});
    console.log(JSON.stringify(result,null,2)); if (!result.ok) process.exitCode=1;
  } else if (command === "compare" && args.length === 2) {
    const result = compareSnapshots(loadDirectory(args[0]),loadDirectory(args[1]),types);
    console.log(JSON.stringify(result,null,2)); if (!result.ok) process.exitCode=1;
  } else {
    throw Error("Usage: generate <type> | validate <directory> [--all] | compare <old-directory> <new-directory>");
  }
} catch (error) { console.error(error.message); process.exitCode=1; }
