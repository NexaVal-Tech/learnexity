<?php

/*
| Database backups (App\Services\DatabaseBackupService).
| A standard MySQL .sql dump, zipped and encrypted (AES-256) with
| BACKUP_PASSWORD, emailed to BACKUP_EMAIL every night and on demand from
| Admin → Backups. Read through config (not env()) so it works after
| `php artisan config:cache`.
*/
return [
    // Who receives the backup emails (comma-separated for several).
    'to' => env('BACKUP_EMAIL', 'info@learnexity.org'),

    // Password that protects every backup zip. REQUIRED — without it no
    // backup is emailed (an unprotected copy of the database must never
    // leave the server).
    'password' => env('BACKUP_PASSWORD'),

    // How many backup files to keep on the server (oldest deleted first).
    'keep' => (int) env('BACKUP_KEEP', 7),

    // Largest attachment per email. A bigger backup is split into numbered
    // parts (.zip.001, .zip.002 …), one email per part, so the whole backup
    // always stays in the inbox. 15 MB keeps each email safely under Gmail's
    // 25 MB limit (attachments grow ~35% when emailed).
    'max_attachment_mb' => (int) env('BACKUP_MAX_ATTACHMENT_MB', 15),

    // Nightly run time (server time, 24h).
    'daily_at' => env('BACKUP_DAILY_AT', '02:30'),
];
