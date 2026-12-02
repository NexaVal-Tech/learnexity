<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Creates an importable database backup:
 *
 *   storage/app/backups/learnexity-db-YYYY-MM-DD-HHMMSS.zip
 *     └─ learnexity-db-YYYY-MM-DD-HHMMSS.sql   (standard MySQL dump)
 *
 * The .sql file has DROP TABLE IF EXISTS + CREATE TABLE + INSERT statements
 * with foreign-key checks switched off during import, so it can be loaded
 * into any MySQL / MariaDB with phpMyAdmin "Import", MySQL Workbench or
 * `mysql dbname < file.sql`.
 *
 * The zip is encrypted with AES-256 (config backup.password) — open it with
 * 7-Zip, WinRAR, Keka or `7z x file.zip` (Windows' built-in unzip can't
 * open AES zips).
 *
 * Uses `mysqldump` when the server has it (fastest, most complete), and a
 * built-in PHP exporter otherwise.
 */
class DatabaseBackupService
{
    public const DIR = 'backups';

    public static function directory(): string
    {
        return storage_path('app/' . self::DIR);
    }

    /** @return array{path:string,file:string,size:int,tables:int,method:string} */
    public function run(): array
    {
        $password = (string) config('backup.password');
        if ($password === '' || strlen($password) < 8) {
            throw new RuntimeException('BACKUP_PASSWORD is not set (or shorter than 8 characters) in .env — refusing to create an unprotected backup.');
        }
        if (!class_exists(\ZipArchive::class)) {
            throw new RuntimeException('The PHP zip extension is missing (apt install php-zip).');
        }

        $dir = self::directory();
        File::ensureDirectoryExists($dir, 0750);
        // Never reachable from the web.
        if (!File::exists($dir . '/.htaccess')) File::put($dir . '/.htaccess', "Require all denied\n");

        $stamp = now()->format('Y-m-d-His');
        $base  = "learnexity-db-{$stamp}";
        $sql   = $dir . "/{$base}.sql";
        $zip   = $dir . "/{$base}.zip";

        $driver = DB::connection()->getDriverName();
        try {
            if ($driver === 'sqlite') {
                [$tables, $method] = $this->dumpSqlite($sql);
            } elseif (in_array($driver, ['mysql', 'mariadb'], true)) {
                [$tables, $method] = $this->dumpMysql($sql);
            } else {
                throw new RuntimeException("Backups support MySQL/MariaDB/SQLite, not \"{$driver}\".");
            }

            $z = new \ZipArchive();
            if ($z->open($zip, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
                throw new RuntimeException('Could not create the backup zip.');
            }
            $z->setPassword($password);
            $z->addFile($sql, basename($sql));
            if (!$z->setEncryptionName(basename($sql), \ZipArchive::EM_AES_256)) {
                $z->close();
                @unlink($zip);
                throw new RuntimeException('This server\'s zip library cannot encrypt (needs libzip with AES). Backup not created.');
            }
            $z->setCompressionName(basename($sql), \ZipArchive::CM_DEFLATE);
            if (!$z->close()) {
                throw new RuntimeException('Could not finish writing the backup zip.');
            }
            @chmod($zip, 0640);
        } finally {
            // The unencrypted .sql never stays on disk.
            if (File::exists($sql)) File::delete($sql);
        }

        $this->prune();

        return ['path' => $zip, 'file' => basename($zip), 'size' => (int) filesize($zip), 'tables' => $tables, 'method' => $method];
    }

    /** Backups on the server, newest first. */
    public static function list(): array
    {
        $dir = self::directory();
        if (!File::isDirectory($dir)) return [];
        return collect(File::files($dir))
            ->filter(fn ($f) => self::validName($f->getFilename()))
            ->sortByDesc(fn ($f) => $f->getMTime())
            ->map(fn ($f) => ['file' => $f->getFilename(), 'size' => $f->getSize(), 'created_at' => date('c', $f->getMTime())])
            ->values()
            ->all();
    }

    public static function validName(string $name): bool
    {
        return (bool) preg_match('/^learnexity-db-\d{4}-\d{2}-\d{2}-\d{6}\.zip$/', $name);
    }

    /** Full path of a backup by name, or null (never follows anything else). */
    public static function pathFor(string $name): ?string
    {
        if (!self::validName($name)) return null;
        $path = self::directory() . '/' . $name;
        return is_file($path) ? $path : null;
    }

    private function prune(): void
    {
        $keep = max(1, (int) config('backup.keep', 7));
        foreach (array_slice(self::list(), $keep) as $old) {
            File::delete(self::directory() . '/' . $old['file']);
        }
    }

    // ── MySQL / MariaDB ──────────────────────────────────────────────────

    /** @return array{0:int,1:string} */
    private function dumpMysql(string $target): array
    {
        $cfg = DB::connection()->getConfig();
        $tables = count($this->baseTables());

        $bin = $this->findBinary(['mysqldump', 'mariadb-dump']);
        if ($bin) {
            $cmd = [$bin,
                '--single-transaction', '--quick', '--skip-lock-tables', '--no-tablespaces',
                '--routines', '--triggers', '--add-drop-table', '--default-character-set=utf8mb4',
                '--host=' . ($cfg['host'] ?? '127.0.0.1'), '--port=' . ($cfg['port'] ?? 3306),
                '--user=' . ($cfg['username'] ?? ''),
            ];
            if (!empty($cfg['unix_socket'])) $cmd[] = '--socket=' . $cfg['unix_socket'];
            $cmd[] = (string) $cfg['database'];

            $out = fopen($target, 'wb');
            $proc = proc_open($cmd, [1 => $out, 2 => ['pipe', 'w']], $pipes, null, [
                // Password via environment, so it never shows in the process list.
                'MYSQL_PWD' => (string) ($cfg['password'] ?? ''),
                'PATH' => getenv('PATH') ?: '/usr/bin:/bin:/usr/local/bin',
            ]);
            if (is_resource($proc)) {
                $err = stream_get_contents($pipes[2]);
                fclose($pipes[2]);
                $code = proc_close($proc);
                fclose($out);
                if ($code === 0 && filesize($target) > 0) {
                    return [$tables, 'mysqldump'];
                }
                Log::warning('mysqldump failed, using the built-in exporter instead', ['code' => $code, 'error' => mb_substr((string) $err, 0, 500)]);
            } else {
                fclose($out);
            }
        }

        return [$this->phpMysqlDump($target), 'php'];
    }

    private function baseTables(): array
    {
        $rows = DB::select("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
        return array_map(fn ($r) => array_values((array) $r)[0], $rows);
    }

    /** Pure-PHP exporter: same importable format as mysqldump. */
    private function phpMysqlDump(string $target): int
    {
        $pdo = DB::connection()->getPdo();
        $fh = fopen($target, 'wb');
        $db = DB::connection()->getDatabaseName();

        fwrite($fh, "-- Learnexity database backup\n-- Database: `{$db}`\n-- Created: " . now()->toDateTimeString() . "\n\n");
        fwrite($fh, "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nSET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\nSET time_zone='+00:00';\n\n");

        $tables = $this->baseTables();
        foreach ($tables as $table) {
            $q = '`' . str_replace('`', '``', $table) . '`';
            $create = (array) DB::selectOne("SHOW CREATE TABLE {$q}");
            $ddl = $create['Create Table'] ?? array_values($create)[1] ?? '';
            fwrite($fh, "--\n-- Table {$q}\n--\nDROP TABLE IF EXISTS {$q};\n{$ddl};\n\n");

            $offset = 0;
            $batch = 500;
            do {
                $rows = DB::select("SELECT * FROM {$q} LIMIT {$batch} OFFSET {$offset}");
                if (!$rows) break;
                $cols = '`' . implode('`, `', array_map(fn ($c) => str_replace('`', '``', $c), array_keys((array) $rows[0]))) . '`';
                $values = [];
                foreach ($rows as $row) {
                    $values[] = '(' . implode(', ', array_map(function ($v) use ($pdo) {
                        if ($v === null) return 'NULL';
                        if (is_int($v) || is_float($v)) return (string) $v;
                        return $pdo->quote((string) $v);
                    }, (array) $row)) . ')';
                }
                fwrite($fh, "INSERT INTO {$q} ({$cols}) VALUES\n" . implode(",\n", $values) . ";\n");
                $offset += $batch;
            } while (count($rows) === $batch);
            fwrite($fh, "\n");
        }

        fwrite($fh, "SET FOREIGN_KEY_CHECKS=1;\n");
        fclose($fh);
        return count($tables);
    }

    // ── SQLite (local development) ───────────────────────────────────────

    /** @return array{0:int,1:string} */
    private function dumpSqlite(string $target): array
    {
        $fh = fopen($target, 'wb');
        fwrite($fh, "-- Learnexity database backup (SQLite)\nPRAGMA foreign_keys=OFF;\nBEGIN TRANSACTION;\n");
        $tables = DB::select("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
        $pdo = DB::connection()->getPdo();
        foreach ($tables as $t) {
            $q = '"' . str_replace('"', '""', $t->name) . '"';
            fwrite($fh, "DROP TABLE IF EXISTS {$q};\n{$t->sql};\n");
            foreach (DB::table($t->name)->cursor() as $row) {
                $vals = implode(', ', array_map(fn ($v) => $v === null ? 'NULL' : (is_int($v) || is_float($v) ? (string) $v : $pdo->quote((string) $v)), (array) $row));
                fwrite($fh, "INSERT INTO {$q} VALUES ({$vals});\n");
            }
        }
        fwrite($fh, "COMMIT;\n");
        fclose($fh);
        return [count($tables), 'sqlite'];
    }

    private function findBinary(array $names): ?string
    {
        foreach ($names as $n) {
            foreach (['/usr/bin/', '/usr/local/bin/', '/bin/'] as $p) {
                if (is_executable($p . $n)) return $p . $n;
            }
        }
        return null;
    }
}
