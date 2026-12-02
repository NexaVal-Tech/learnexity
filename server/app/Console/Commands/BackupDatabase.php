<?php

namespace App\Console\Commands;

use App\Jobs\RunDatabaseBackupJob;
use Illuminate\Console\Command;

/**
 * php artisan learnexity:backup            → create + email a backup right now
 * php artisan learnexity:backup --queue    → hand it to the queue worker instead
 * (Runs automatically every night — see routes/console.php.)
 */
class BackupDatabase extends Command
{
    protected $signature = 'learnexity:backup {--queue : Run through the queue worker} {--trigger=scheduled}';
    protected $description = 'Create an encrypted, importable database backup and email it to BACKUP_EMAIL.';

    public function handle(): int
    {
        $trigger = (string) $this->option('trigger');
        if ($this->option('queue')) {
            RunDatabaseBackupJob::dispatch($trigger);
            $this->info('Backup queued.');
            return self::SUCCESS;
        }

        $this->info('Creating backup…');
        RunDatabaseBackupJob::dispatchSync($trigger);
        $last = cache('backup:last');
        if (!empty($last['ok'])) {
            $this->info("Done: {$last['file']} (" . round($last['size'] / 1024) . " KB, {$last['tables']} tables, via {$last['method']}) — emailed to " . config('backup.to'));
            return self::SUCCESS;
        }
        $this->error('Backup failed: ' . ($last['error'] ?? 'see storage/logs/laravel.log'));
        return self::FAILURE;
    }
}
