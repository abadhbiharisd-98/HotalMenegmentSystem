/**
 * Non-destructive PostgreSQL Backup Utility
 * Generates a timestamped SQL backup file in backend/backups/
 */
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

function findPgDump() {
  const candidates = [
    "pg_dump",
    "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe",
    "C:\\Program Files\\PostgreSQL\\17\\bin\\pg_dump.exe",
    "C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe",
  ];
  for (const bin of candidates) {
    if (bin === "pg_dump") {
      try {
        execFileSync(bin, ["--version"], { stdio: "ignore" });
        return bin;
      } catch {
        // Not on PATH
      }
    } else if (fs.existsSync(bin)) {
      return bin;
    }
  }
  return null;
}

function runBackup() {
  const pgDump = findPgDump();
  if (!pgDump) {
    console.error("ERROR: pg_dump binary not found on PATH or standard PostgreSQL directories.");
    process.exit(1);
  }

  const backupDir = path.join(__dirname, "../backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dbName = process.env.DB_NAME || "hotel_management";
  const outFile = path.join(backupDir, `${dbName}_backup_${stamp}.sql`);

  const args = [
    "-h", process.env.DB_HOST || "localhost",
    "-p", String(process.env.DB_PORT || 5432),
    "-U", process.env.DB_USER || "postgres",
    "-d", dbName,
    "--no-owner",
    "--no-privileges",
    "-f", outFile,
  ];

  console.log(`Creating PostgreSQL backup: ${outFile}`);
  execFileSync(pgDump, args, {
    env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD || "" },
    stdio: "inherit",
  });

  const stats = fs.statSync(outFile);
  console.log(`Backup completed successfully (${stats.size} bytes): ${outFile}`);
}

runBackup();
