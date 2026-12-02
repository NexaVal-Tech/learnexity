<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CmsMedia;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Big video uploads for the CMS media library, in small pieces, so the
 * size is no longer limited by PHP / nginx per-request limits:
 *
 *   POST /api/admin/cms/media/chunked/start          { name, size } → { upload_id, chunk_size }
 *   POST /api/admin/cms/media/chunked/{id}?index=N   raw bytes of piece N (in order)
 *   POST /api/admin/cms/media/chunked/{id}/finish    { alt? } → { media }
 *
 * Only MP4 / WebM / MOV. The finished file's real content is checked
 * (video signature) before it is published; pieces live in a private temp
 * folder and are deleted when finished, cancelled or abandoned (24h).
 */
class AdminCmsChunkedUploadController extends Controller
{
    private const EXTENSIONS = ['mp4', 'webm', 'mov', 'm4v'];
    private const CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB — under PHP's default 8 MB post limit

    private function maxBytes(): int
    {
        return max(50, (int) config('app.cms_video_max_mb', 2048)) * 1024 * 1024;
    }

    private function dir(): string
    {
        return storage_path('app/chunk-uploads');
    }

    public function start(Request $request): JsonResponse
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'size' => 'required|integer|min:1',
        ]);

        $ext = strtolower(pathinfo((string) $request->input('name'), PATHINFO_EXTENSION));
        if (!in_array($ext, self::EXTENSIONS, true)) {
            return response()->json(['message' => 'Only MP4, WebM or MOV videos can be uploaded this way.'], 422);
        }
        $size = (int) $request->input('size');
        if ($size > $this->maxBytes()) {
            return response()->json(['message' => 'Videos can be up to ' . round($this->maxBytes() / 1073741824, 1) . ' GB.'], 422);
        }

        File::ensureDirectoryExists($this->dir(), 0750);
        $this->cleanupAbandoned();

        $id = (string) Str::uuid();
        Cache::put("cms-upload:$id", [
            'admin' => $request->user()?->id,
            'name'  => mb_substr((string) $request->input('name'), 0, 255),
            'ext'   => $ext,
            'size'  => $size,
            'next'  => 0,
            'received' => 0,
        ], now()->addHours(24));
        touch($this->dir() . "/$id.part");

        return response()->json(['upload_id' => $id, 'chunk_size' => self::CHUNK_BYTES]);
    }

    public function chunk(Request $request, string $id): JsonResponse
    {
        $meta = $this->meta($request, $id);
        $index = (int) $request->query('index', -1);

        // Same piece sent twice (e.g. a retry after a dropped connection) → already have it.
        if ($index === $meta['next'] - 1) {
            return response()->json(['received' => $meta['received']]);
        }
        if ($index !== $meta['next']) {
            return response()->json(['message' => 'Upload pieces arrived out of order. Please try again.', 'expected' => $meta['next']], 409);
        }

        $data = $request->getContent();
        $len = strlen($data);
        if ($len === 0 || $len > self::CHUNK_BYTES + 1024) {
            return response()->json(['message' => 'Invalid upload piece.'], 422);
        }
        if ($meta['received'] + $len > $meta['size']) {
            return response()->json(['message' => 'The upload is bigger than announced.'], 422);
        }

        file_put_contents($this->dir() . "/$id.part", $data, FILE_APPEND | LOCK_EX);
        $meta['next']++;
        $meta['received'] += $len;
        Cache::put("cms-upload:$id", $meta, now()->addHours(24));

        return response()->json(['received' => $meta['received']]);
    }

    public function finish(Request $request, string $id): JsonResponse
    {
        $request->validate(['alt' => 'nullable|string|max:255']);
        $meta = $this->meta($request, $id);
        $tmp = $this->dir() . "/$id.part";

        if ($meta['received'] !== $meta['size'] || filesize($tmp) !== $meta['size']) {
            return response()->json(['message' => 'The upload is incomplete. Please try again.'], 422);
        }
        if (!$this->looksLikeVideo($tmp, $meta['ext'])) {
            $this->discard($id);
            return response()->json(['message' => 'That file is not a valid MP4 / WebM / MOV video.'], 422);
        }

        $folder = 'cms/videos/' . now()->format('Y/m');
        $base = Str::slug(pathinfo($meta['name'], PATHINFO_FILENAME)) ?: 'video';
        $path = $folder . '/' . $base . '-' . Str::random(8) . '.' . $meta['ext'];

        Storage::disk('public')->makeDirectory($folder);
        if (!@rename($tmp, Storage::disk('public')->path($path))) {
            // Different filesystem → copy as a stream.
            $in = fopen($tmp, 'rb');
            Storage::disk('public')->writeStream($path, $in);
            if (is_resource($in)) fclose($in);
            @unlink($tmp);
        }
        Cache::forget("cms-upload:$id");

        $mime = ['mp4' => 'video/mp4', 'm4v' => 'video/mp4', 'webm' => 'video/webm', 'mov' => 'video/quicktime'][$meta['ext']];
        $media = CmsMedia::create([
            'type'          => 'video',
            'path'          => $path,
            'url'           => Storage::disk('public')->url($path),
            'mime_type'     => $mime,
            'size'          => $meta['size'],
            'original_name' => $meta['name'],
            'alt'           => $request->input('alt'),
            'uploaded_by'   => $request->user()->id,
        ]);

        return response()->json(['media' => $media], 201);
    }

    public function cancel(Request $request, string $id): JsonResponse
    {
        $this->meta($request, $id);
        $this->discard($id);
        return response()->json(['message' => 'Upload cancelled.']);
    }

    // ── helpers ─────────────────────────────────────────────────────────

    private function meta(Request $request, string $id): array
    {
        abort_unless(Str::isUuid($id), 404);
        $meta = Cache::get("cms-upload:$id");
        abort_unless(is_array($meta) && $meta['admin'] === $request->user()?->id, 404, 'Upload not found or expired. Please start again.');
        abort_unless(is_file($this->dir() . "/$id.part"), 404, 'Upload not found or expired. Please start again.');
        return $meta;
    }

    private function discard(string $id): void
    {
        Cache::forget("cms-upload:$id");
        @unlink($this->dir() . "/$id.part");
    }

    private function cleanupAbandoned(): void
    {
        foreach (glob($this->dir() . '/*.part') ?: [] as $f) {
            if (filemtime($f) < time() - 86400) @unlink($f);
        }
    }

    /** Real video signature, not just the extension. */
    private function looksLikeVideo(string $path, string $ext): bool
    {
        $h = fopen($path, 'rb');
        $head = $h ? (string) fread($h, 64) : '';
        if ($h) fclose($h);
        if (strlen($head) < 12) return false;

        if ($ext === 'webm') {
            return strncmp($head, "\x1A\x45\xDF\xA3", 4) === 0; // EBML
        }
        // MP4 / MOV / M4V: an ISO-BMFF box ("ftyp", or QuickTime "moov"/"mdat"/"wide"/"free") at offset 4.
        return in_array(substr($head, 4, 4), ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'], true);
    }
}
