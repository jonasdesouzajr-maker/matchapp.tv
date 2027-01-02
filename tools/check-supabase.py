"""Offline structural checks. Live migrations and deployment stay separate."""
from pathlib import Path
import re
import subprocess
import tomllib


root = Path(__file__).resolve().parents[1] / "supabase"
with (root / "config.toml").open("rb") as file:
    config = tomllib.load(file)

functions = root / "functions"
for name, settings in config["functions"].items():
    entry = settings.get("entrypoint", f"functions/{name}/index.ts")
    if not (root / entry).is_file():
        raise SystemExit(f"Missing entrypoint for {name}")
    if "verify_jwt" in settings and not isinstance(settings["verify_jwt"], bool):
        raise SystemExit(f"Invalid verify_jwt for {name}")
if config["functions"]["catalog-vibe-lab"]["verify_jwt"] is not False:
    raise SystemExit("Private evaluation requires handler-level GitHub OIDC verification")

versions = {}
for migration in sorted((root / "migrations").glob("*.sql")):
    match = re.fullmatch(r"([0-9]+)_.+\.sql", migration.name)
    if not match or not migration.read_text(encoding="utf-8-sig").strip():
        raise SystemExit(f"Invalid or empty migration {migration.name}")
    version = match[1]
    if version in versions:
        raise SystemExit(f"Duplicate version in {migration.name} and {versions[version]}")
    versions[version] = migration.name

sources = sorted(functions.rglob("*.ts"))
if not versions or not sources:
    raise SystemExit("Missing migrations or function sources")
parser = """
const {readFileSync} = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
for (const path of process.argv.slice(1)) {
  stripTypeScriptTypes(readFileSync(path, 'utf8'), {mode:'transform', sourceUrl:path});
}
"""
subprocess.run(["node", "-e", parser, *map(str, sources)], check=True)
print(f"Validated config, {len(versions)} migration versions and {len(sources)} TypeScript sources")
