#!/usr/bin/env node
// Copy the live (Neon) database into the local Docker one, replacing what's there.
//
//   node scripts/pull-live-db.mjs              -> copy now
//   node scripts/pull-live-db.mjs --dry-run    -> do everything except the replacing, and compare the two
//   node scripts/pull-live-db.mjs install      -> run it every Sunday at 10:00 (macOS)
//   node scripts/pull-live-db.mjs uninstall    -> stop the Sunday run
//
// Live is only read. The copy is built in a second local database next to yours,
// brought up to this checkout's migrations, and swapped in at the very end: if
// anything fails before that, the local database is untouched. The one it replaces
// is saved in ./backups first (the newest 8 of these are kept).
//
// Reads HOSTED_DATABASE_URL and DATABASE_URL from app/.env, and refuses a
// DATABASE_URL that isn't on this computer. Never prints a password.
//
// Undo: docker exec -i workspace-db pg_restore -U workspace -d workspace \
//         --clean --if-exists --no-owner < backups/local-before-live-copy-<when>.dump
//
// Zero dependencies, like setup.mjs.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SCRIPT), "..");
const APP = join(ROOT, "app");
const ENV_FILE = join(APP, ".env");
const BACKUP_DIR = join(ROOT, "backups");
const LOG = join(BACKUP_DIR, "pull-live-db.log");
const CONTAINER = "workspace-db";
/** Live runs Postgres 18, and pg_dump can't be older than the server (skills.md §11a). */
const TOOLS = "postgres:18";
const KEEP = 8;

const LABEL = "app.worknest.pull-live-db";
const PLIST = join(homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);

const args = process.argv.slice(2);
const command = args.find((arg) => !arg.startsWith("--")) ?? "run";
const DRY_RUN = args.includes("--dry-run");
/** Started by the Sunday timer: nobody is watching, so a failure shows a notification. */
const SCHEDULED = args.includes("--scheduled");

const step = (message) => console.log(`› ${message}`);
const done = (message) => console.log(`  ✓ ${message}`);
const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
const mb = (file) => `${(statSync(file).size / 1024 / 1024).toFixed(2)} MB`;

/** Both connection strings: never in an error message. */
const secrets = [];
const clean = (text) => secrets.reduce((all, secret) => all.replaceAll(secret, "<hidden>"), text ?? "").trim();

/** Runs a command and resolves with what it printed. `input` and `output` are files. */
function run(name, params, { env, cwd = ROOT, input, output } = {}) {
  return new Promise((resolve, reject) => {
    const from = input ? openSync(input, "r") : "ignore";
    const to = output ? openSync(output, "w", 0o600) : "pipe";
    const child = spawn(name, params, { cwd, env: { ...process.env, ...env }, stdio: [from, to, "pipe"] });
    let printed = "";
    let errors = "";
    child.stdout?.on("data", (chunk) => { printed += chunk; });
    child.stderr.on("data", (chunk) => { errors += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      for (const file of [from, to]) if (typeof file === "number") closeSync(file);
      if (code === 0) resolve(printed.trim());
      else reject(new Error(`\`${name} ${params[0]}\` failed (${code}):\n${clean(errors || printed).split("\n").slice(-12).join("\n")}`));
    });
  });
}

// Settings ---------------------------------------------------------------------------

function readSettings() {
  if (!existsSync(ENV_FILE)) throw new Error("app/.env not found. Run `npm run setup` first.");
  const file = readFileSync(ENV_FILE, "utf8");
  // An exported value (a one-off run, a test) wins over app/.env.
  const read = (name) => {
    const raw = process.env[name]?.trim() || file.match(new RegExp(`^${name}\\s*=\\s*"?([^"\\n]*)"?`, "m"))?.[1]?.trim();
    if (!raw) throw new Error(`${name} is empty in app/.env.`);
    secrets.push(raw);
    try { return new URL(raw); } catch { throw new Error(`${name} in app/.env isn't a valid URL.`); }
  };

  const live = read("HOSTED_DATABASE_URL");
  live.hostname = live.hostname.replace("-pooler.", "."); // pg_dump doesn't work through the pooler
  live.searchParams.delete("channel_binding");
  if (!live.searchParams.has("sslmode")) live.searchParams.set("sslmode", "require");

  const local = read("DATABASE_URL");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(local.hostname)) throw new Error(`DATABASE_URL points to ${local.hostname}, not this computer. Nothing was changed.`);
  const name = decodeURIComponent(local.pathname.slice(1));
  // It goes into SQL as an identifier.
  if (!/^[a-z][a-z0-9_]{0,40}$/.test(name) || ["postgres", "template0", "template1"].includes(name)) throw new Error(`"${name}" isn't a database this script can replace.`);

  secrets.push(live.toString(), local.toString());
  if (live.password) secrets.push(decodeURIComponent(live.password));
  return { live, local, name, user: decodeURIComponent(local.username) };
}

// Docker -----------------------------------------------------------------------------

const dockerRuns = () => spawnSync("docker", ["info"], { stdio: "ignore" }).status === 0;

async function startDocker(local) {
  if (!dockerRuns()) {
    if (process.platform !== "darwin") throw new Error("Docker isn't running.");
    step("Starting Docker …");
    spawnSync("open", ["-ga", "Docker"]);
    for (let waited = 0; !dockerRuns(); waited += 5) {
      if (waited >= 180) throw new Error("Docker didn't start within 3 minutes.");
      await sleep(5);
    }
  }
  await run("docker", ["compose", "up", "-d", "--wait"]);
  // DATABASE_URL and the container must be the same server, or the backup and the swap hit the wrong one.
  const port = (await run("docker", ["port", CONTAINER, "5432/tcp"])).split("\n")[0].split(":").at(-1);
  if (port !== (local.port || "5432")) throw new Error(`DATABASE_URL uses port ${local.port || 5432}, but ${CONTAINER} is on ${port}. Nothing was changed.`);
}

// The copy ---------------------------------------------------------------------------

/** The Sunday run often starts as the Mac wakes, before its network is back. */
async function dumpLive(live, file) {
  const attempts = SCHEDULED ? 5 : 1;
  for (let attempt = 1; ; attempt++) {
    try {
      // The address goes in as an environment variable, so it isn't in the process list.
      return await run("docker", ["run", "--rm", "-e", "LIVE_URL", TOOLS, "sh", "-c", 'exec pg_dump --no-owner --no-privileges "$LIVE_URL"'], { env: { LIVE_URL: live.toString() }, output: file });
    } catch (error) {
      if (attempt === attempts) throw error;
      console.log(`  Attempt ${attempt} failed, trying again in a minute.`);
      await sleep(60);
    }
  }
}

async function copy() {
  const { live, local, name, user } = readSettings();
  const incoming = `${name}_incoming`;
  const replaced = `${name}_replaced`;
  const psql = (database, ...sql) => run("docker", ["exec", CONTAINER, "psql", "-U", user, "-d", database, "-v", "ON_ERROR_STOP=1", "-qAt", ...sql.flatMap((line) => ["-c", line])]);
  const drop = (database) => psql("postgres", `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  const exists = async (database) => (await psql("postgres", `SELECT 1 FROM pg_database WHERE datname = '${database}'`)) === "1";

  const putBack = () => psql("postgres", `ALTER DATABASE ${replaced} RENAME TO ${name}`, `ALTER DATABASE ${name} WITH ALLOW_CONNECTIONS true`);

  await startDocker(local);
  // Left by a run that was cut off in the middle of the swap: put it back first.
  if (!(await exists(name)) && (await exists(replaced))) await putBack();

  const folder = mkdtempSync(join(tmpdir(), "worknest-live-"));
  try {
    const dump = join(folder, "live.sql");
    step(`Reading live (${live.hostname}) …`);
    await dumpLive(live, dump);
    done(mb(dump));

    step("Building the copy next to your local database …");
    await drop(incoming);
    await psql("postgres", `CREATE DATABASE ${incoming}`);
    // psql 18 understands everything pg_dump 18 writes. Two settings don't exist on the local
    // server and are left out: transaction_timeout (new in 17) and Neon's own pg_attver on
    // columns. Any other error stops the run.
    await run("docker", ["run", "--rm", "-i", "--network", `container:${CONTAINER}`, "-e", "PGPASSWORD", TOOLS, "sh", "-c",
      `sed -e '/^SET transaction_timeout = 0;$/d' -e '/^ALTER TABLE ONLY .* SET (pg_attver=[0-9]*);$/d' | psql -h localhost -U "$0" -d "$1" -v ON_ERROR_STOP=1 -q --single-transaction -o /dev/null`, user, incoming],
    { env: { PGPASSWORD: decodeURIComponent(local.password) }, input: dump });
    if (!Number(await psql(incoming, 'SELECT count(*) FROM "User"'))) throw new Error("The copy has no users in it, so it wasn't used.");

    // This checkout can be ahead of live (a branch with a new migration).
    const target = new URL(local);
    target.pathname = `/${incoming}`;
    await run(join(APP, "node_modules", ".bin", "prisma"), ["migrate", "deploy"], { cwd: APP, env: { DATABASE_URL: target.toString() } });
    done("Restored, and on this checkout's migrations");

    if (await exists(name)) await compare(psql, name, incoming);
    if (DRY_RUN) { console.log("Dry run: your local database wasn't changed."); return; }

    if (await exists(name)) {
      step("Saving your local database …");
      const backup = await backUp(name, user);
      done(`backups/${backup}`);
    }

    step("Swapping the copy in …");
    await drop(replaced);
    if (await exists(name)) {
      // One connection, so a dev server can't get back in between the two statements.
      await psql("postgres", `ALTER DATABASE ${name} WITH ALLOW_CONNECTIONS false`, `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${name}'`, `ALTER DATABASE ${name} RENAME TO ${replaced}`)
        .catch(async (error) => { await psql("postgres", `ALTER DATABASE ${name} WITH ALLOW_CONNECTIONS true`).catch(() => undefined); throw error; });
    }
    try {
      await psql("postgres", `ALTER DATABASE ${incoming} RENAME TO ${name}`);
    } catch (error) {
      if (await exists(replaced)) await putBack();
      throw error;
    }
    await drop(replaced);
    done("Your local database is now a copy of live");
  } finally {
    rmSync(folder, { recursive: true, force: true });
    await drop(incoming).catch(() => undefined);
  }
}

/** Rows per table, where the two differ: what the swap changes. */
async function compare(psql, name, incoming) {
  const count = async (database) => {
    const tables = (await psql(database, "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).split("\n").filter(Boolean);
    if (!tables.length) return new Map();
    const rows = await psql(database, tables.map((table) => `SELECT '${table}', count(*) FROM public."${table}"`).join(" UNION ALL "));
    return new Map(rows.split("\n").map((row) => row.split("|")));
  };
  const [before, after] = [await count(name), await count(incoming)];
  const changed = [...new Set([...before.keys(), ...after.keys()])].sort().filter((table) => before.get(table) !== after.get(table));
  console.log(changed.length ? "  Rows, local → live:" : "  Same number of rows in every table.");
  for (const table of changed) console.log(`    ${table}: ${before.get(table) ?? "none"} → ${after.get(table) ?? "none"}`);
}

async function backUp(name, user) {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  // Year first, so the names sort by date. The time keeps a second run from replacing the first one's backup.
  const prefix = `${name === "workspace" ? "local" : name}-before-live-copy-`;
  const file = `${prefix}${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.dump`;
  const path = join(BACKUP_DIR, file);
  try {
    await run("docker", ["exec", CONTAINER, "pg_dump", "-U", user, "-d", name, "--no-owner", "--format=custom"], { output: path });
    if (!statSync(path).size) throw new Error("The backup came out empty.");
  } catch (error) {
    rmSync(path, { force: true });
    throw error;
  }
  chmodSync(path, 0o600);
  // Only this script's own backups: the ones made by hand stay.
  const mine = readdirSync(BACKUP_DIR).filter((entry) => entry.startsWith(prefix) && entry.endsWith(".dump")).sort().reverse();
  for (const old of mine.slice(KEEP)) rmSync(join(BACKUP_DIR, old));
  return file;
}

// The Sunday timer -------------------------------------------------------------------

const domain = `gui/${process.getuid?.()}`;
const stopTimer = () => run("launchctl", ["bootout", `${domain}/${LABEL}`]).catch(() => undefined);
const xml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** A Node that stays put: Homebrew's own path changes when it's upgraded. */
const stableNode = () => ["/opt/homebrew/bin/node", "/usr/local/bin/node"].find((path) => existsSync(path)) ?? process.execPath;

async function install() {
  if (process.platform !== "darwin") throw new Error("The timer needs a Mac.");
  readSettings(); // a missing setting should show now, not on Sunday
  mkdirSync(BACKUP_DIR, { recursive: true });
  mkdirSync(dirname(PLIST), { recursive: true });
  writeFileSync(PLIST, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${xml(stableNode())}</string><string>${xml(SCRIPT)}</string><string>run</string><string>--scheduled</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartCalendarInterval</key>
  <dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>${xml(LOG)}</string>
  <key>StandardErrorPath</key><string>${xml(LOG)}</string>
</dict>
</plist>
`);
  await stopTimer();
  // launchctl may still be letting go of an earlier timer, so try a few times.
  for (let attempt = 1; ; attempt++) {
    try { await run("launchctl", ["bootstrap", domain, PLIST]); break; } catch (error) {
      if (attempt === 5) throw error;
      await sleep(1);
    }
  }
  console.log("Done. It runs every Sunday at 10:00, or when the Mac next wakes if it was asleep then.");
  console.log("Results: backups/pull-live-db.log");
}

async function uninstall() {
  await stopTimer();
  rmSync(PLIST, { force: true });
  console.log("The Sunday run is off. Your database and backups stay.");
}

// ------------------------------------------------------------------------------------

try {
  if (SCHEDULED) console.log(`\n${new Date().toLocaleString()}`);
  // A mistyped --dry-run must not turn into the real thing.
  const unknown = args.find((arg) => arg !== command && !["--dry-run", "--scheduled"].includes(arg));
  if (unknown) throw new Error(`Unknown option "${unknown}". Nothing was changed.`);
  if (command === "run") await copy();
  else if (command === "install") await install();
  else if (command === "uninstall") await uninstall();
  else throw new Error(`Unknown command "${command}". Use run, install or uninstall.`);
} catch (error) {
  console.error(`✗ ${clean(error.message)}`);
  if (SCHEDULED) spawnSync("osascript", ["-e", 'display notification "The Sunday copy of the live database failed. See backups/pull-live-db.log." with title "WorkNest"']);
  process.exitCode = 1;
}
