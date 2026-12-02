<?php

namespace App\Jobs;

use App\Mail\DatabaseBackupMail;
use App\Services\DatabaseBackupService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/** Creates an encrypted database backup and emails it (see DatabaseBackupService). */
class RunDatabaseBackupJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public $tries = 1;
    public $timeout = 280; // under the worker's --timeout=300

    public function __construct(public string $trigger = 'scheduled', public ?string $requestedBy = null)
    {
        $this->onQueue('default');
    }

    public function handle(DatabaseBackupService $service): void
    {
        try {
            $this->runBackup($service);
        } finally {
            Cache::forget('backup:running'); // lets "Back up now" be used again
        }
    }

    private function runBackup(DatabaseBackupService $service): void
    {
        $started = microtime(true);
        try {
            $b = $service->run();
        } catch (\Throwable $e) {
            Log::error('Database backup FAILED: ' . $e->getMessage());
            Cache::put('backup:last', ['ok' => false, 'error' => mb_substr($e->getMessage(), 0, 300), 'at' => now()->toIso8601String(), 'trigger' => $this->trigger], now()->addDays(30));
            $this->notifyFailure($e->getMessage());
            return;
        }

        $maxBytes = max(1, min(18, (int) config('backup.max_attachment_mb', 15))) * 1024 * 1024;
        $parts = $b['size'] > $maxBytes ? $this->split($b['path'], $maxBytes) : [$b['path']];

        try {
            foreach ($this->recipients() as $to) {
                foreach ($parts as $i => $partPath) {
                    Mail::to($to)->send(new DatabaseBackupMail($b, $partPath, $i + 1, count($parts), $this->trigger, $this->requestedBy));
                }
            }
        } finally {
            // Split parts are only for emailing; the full zip stays on the server.
            if (count($parts) > 1) foreach ($parts as $p) @unlink($p);
        }

        Cache::put('backup:last', [
            'ok' => true, 'file' => $b['file'], 'size' => $b['size'], 'tables' => $b['tables'], 'method' => $b['method'],
            'emailed' => count($parts) > 1 ? count($parts) . ' emails (split into parts)' : '1 email', 'parts' => count($parts), 'at' => now()->toIso8601String(), 'trigger' => $this->trigger,
            'seconds' => round(microtime(true) - $started, 1),
        ], now()->addDays(30));

        Log::info('Database backup sent', ['file' => $b['file'], 'size' => $b['size'], 'method' => $b['method'], 'trigger' => $this->trigger]);
    }

    /**
     * Cut the zip into numbered pieces: name.zip.001, name.zip.002 …
     * 7-Zip opens name.zip.001 directly; or join them first:
     *   Windows: copy /b name.zip.001+name.zip.002 name.zip
     *   Mac/Linux: cat name.zip.0* > name.zip
     */
    private function split(string $path, int $chunk): array
    {
        $in = fopen($path, 'rb');
        $parts = [];
        $n = 1;
        while (!feof($in)) {
            $data = fread($in, $chunk);
            if ($data === '' || $data === false) break;
            $part = sprintf('%s.%03d', $path, $n++);
            file_put_contents($part, $data);
            $parts[] = $part;
        }
        fclose($in);
        return $parts;
    }

    private function recipients(): array
    {
        return array_values(array_filter(
            array_map('trim', explode(',', (string) config('backup.to'))),
            fn ($e) => filter_var($e, FILTER_VALIDATE_EMAIL)
        ));
    }

    private function notifyFailure(string $error): void
    {
        foreach ($this->recipients() as $to) {
            try {
                Mail::raw(
                    "The Learnexity database backup could not be created.\n\nReason: {$error}\n\nPlease check the server (storage/logs/laravel.log) or run: php artisan learnexity:backup",
                    fn ($m) => $m->to($to)->subject('Learnexity database backup FAILED — ' . now()->format('M j, Y'))
                );
            } catch (\Throwable) {
                // nothing more we can do
            }
        }
    }
}
