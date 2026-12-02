<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\RunDatabaseBackupJob;
use App\Services\DatabaseBackupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Admin → Backups (super admins only).
 *   GET  /api/admin/backups                 status + files on the server
 *   POST /api/admin/backups/run             "Back up now"
 *   GET  /api/admin/backups/{file}/download download a stored (encrypted) backup
 */
class AdminBackupController extends Controller
{
    public function index(): JsonResponse
    {
        $pw = (string) config('backup.password');
        return response()->json([
            'recipient'      => config('backup.to'),
            'password_set'   => strlen($pw) >= 8,
            'daily_at'       => config('backup.daily_at'),
            'keep'           => (int) config('backup.keep'),
            'last'           => Cache::get('backup:last'),
            'running'        => Cache::has('backup:running'),
            'backups'        => DatabaseBackupService::list(),
        ]);
    }

    public function run(Request $request): JsonResponse
    {
        if (strlen((string) config('backup.password')) < 8) {
            return response()->json(['message' => 'Set BACKUP_PASSWORD (at least 8 characters) in the server .env first.'], 422);
        }
        // One at a time (lock clears after 10 minutes in case a worker dies).
        if (!Cache::add('backup:running', true, now()->addMinutes(10))) {
            return response()->json(['message' => 'A backup is already being created. It will arrive by email shortly.'], 409);
        }
        $admin = $request->user('admin') ?? $request->user();
        RunDatabaseBackupJob::dispatch('manual', $admin?->name ?? $admin?->email);

        return response()->json(['message' => 'Backup started — it will be emailed to ' . config('backup.to') . ' within a few minutes.']);
    }

    public function download(string $file)
    {
        $path = DatabaseBackupService::pathFor($file);
        abort_unless($path, 404);
        return response()->download($path, $file, ['Content-Type' => 'application/zip', 'Cache-Control' => 'no-store']);
    }
}
