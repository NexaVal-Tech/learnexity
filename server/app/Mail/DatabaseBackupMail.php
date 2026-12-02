<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * The database backup, always as an attachment (never a link) so it stays
 * in the inbox for good. Large backups arrive as several emails, one per
 * numbered part (.zip.001, .zip.002 …).
 */
class DatabaseBackupMail extends Mailable
{
    use Queueable;

    public function __construct(
        public array $backup,
        public string $attachmentPath,
        public int $part,
        public int $parts,
        public string $trigger,
        public ?string $requestedBy
    ) {}

    public function envelope(): Envelope
    {
        $suffix = $this->parts > 1 ? " (part {$this->part} of {$this->parts})" : '';
        return new Envelope(subject: 'Learnexity database backup — ' . now()->format('M j, Y g:i A') . $suffix);
    }

    public function content(): Content
    {
        return new Content(view: 'emails.admin.database_backup', with: [
            'file'     => $this->backup['file'],
            'size'     => $this->human($this->backup['size']),
            'tables'   => $this->backup['tables'],
            'part'     => $this->part,
            'parts'    => $this->parts,
            'partName' => basename($this->attachmentPath),
            'trigger'  => $this->trigger === 'manual' ? 'Backup now (requested by ' . ($this->requestedBy ?: 'an admin') . ')' : 'Nightly automatic backup',
            'sqlName'  => preg_replace('/\.zip$/', '.sql', $this->backup['file']),
        ]);
    }

    public function attachments(): array
    {
        $mime = $this->parts > 1 ? 'application/octet-stream' : 'application/zip';
        return [Attachment::fromPath($this->attachmentPath)->as(basename($this->attachmentPath))->withMime($mime)];
    }

    private function human(int $bytes): string
    {
        return $bytes >= 1048576 ? round($bytes / 1048576, 1) . ' MB' : max(1, round($bytes / 1024)) . ' KB';
    }
}
