<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\RunDatabaseBackupJob;
use App\Services\DatabaseBackupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Log;

/**
 * Admin → Backups (super admins only, AND unlocked with the backup password).
 *   POST /api/admin/backups/unlock          { password } → 15-minute access token
 *   (every other call needs header  X-Backup-Token: <token>)
 *   GET  /api/admin/backups                 status + files on the server
 *   POST /api/admin/backups/run             "Back up now"
 *   GET  /api/admin/backups/{file}/download download a stored (encrypted) backup
 */
class AdminBackupController extends Controller
{
    private const TOKEN_MINUTES = 15;

    /** Check the backup password and hand out a short-lived access token. */
    public function unlock(Request $request): JsonResponse
    {
        $request->validate(['password' => 'required|string|max:200']);
        $admin = $request->user('admin') ?? $request->user();
        $real = (string) config('backup.password');

        if (strlen($real) < 8) {
            return response()->json(['message' => 'No backup password is set on the server yet (BACKUP_PASSWORD in .env).'], 422);
        }
        if (!hash_equals($real, (string) $request->input('password'))) {
            Log::warning('Backup page: wrong password', ['admin_id' => $admin?->id, 'ip' => $request->ip()]);
            return response()->json(['message' => 'Incorrect backup password.'], 403);
        }

        $token = Crypt::encryptString(json_encode(['a' => $admin?->id, 'e' => now()->addMinutes(self::TOKEN_MINUTES)->timestamp]));
        return response()->json(['token' => $token, 'expires_in' => self::TOKEN_MINUTES * 60]);
    }

    /** Every backup action needs a valid, unexpired token for this admin. */
    private function guard(Request $request): void
    {
        $admin = $request->user('admin') ?? $request->user();
        try {
            $data = json_decode(Crypt::decryptString((string) $request->header('X-Backup-Token', '')), true);
        } catch (\Throwable) {
            $data = null;
        }
        $ok = is_array($data) && ($data['a'] ?? null) === $admin?->id && (int) ($data['e'] ?? 0) > now()->timestamp;
        abort_unless($ok, 423, 'Backups are locked. Enter the backup password.');
    }

    public function index(Request $request): JsonResponse
    {
        $this->guard($request);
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
        $this->guard($request);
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

    public function download(Request $request, string $file)
    {
        $this->guard($request);
        $path = DatabaseBackupService::pathFor($file);
        abort_unless($path, 404);
        return response()->download($path, $file, ['Content-Type' => 'application/zip', 'Cache-Control' => 'no-store']);
    }
}
