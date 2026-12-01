<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;

/**
 * php artisan learnexity:mail-doctor you@example.com
 *
 * Explains why an email isn't arriving: shows the mail + queue settings the
 * app is REALLY using (no passwords), which queues have emails waiting, the
 * most recent failures with their real error, and sends three test emails —
 * one directly, one through the "emails" queue and one through the
 * "default" queue — so you can see which route works.
 */
class MailDoctor extends Command
{
    protected $signature = 'learnexity:mail-doctor {email : Where to send the test emails} {--no-send : Only report, send nothing}';
    protected $description = 'Diagnose email delivery (settings, waiting/failed jobs, test sends).';

    public function handle(): int
    {
        $to = (string) $this->argument('email');
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            $this->error('Please give a valid email address.');
            return self::FAILURE;
        }

        $this->line('');
        $this->info('1) Settings the app is using' . (app()->configurationIsCached() ? ' (from the config cache)' : ''));
        $mailer = config('mail.default');
        $smtp = config("mail.mailers.$mailer", []);
        $this->table(['Setting', 'Value'], [
            ['Mailer', $mailer],
            ['Host', $smtp['host'] ?? '—'],
            ['Port', $smtp['port'] ?? '—'],
            ['Scheme', $smtp['scheme'] ?? '(auto)'],
            ['Username', $smtp['username'] ?? '—'],
            ['Password set?', !empty($smtp['password']) ? 'yes' : 'NO'],
            ['Timeout (s)', (string) ($smtp['timeout'] ?? 'none')],
            ['From', config('mail.from.address') . ' (' . config('mail.from.name') . ')'],
            ['Queue connection', config('queue.default')],
            ['Website (links in emails)', config('app.frontend_url')],
            ['Admin notices go to', config('app.admin_notification_email') ?: '—'],
        ]);
        if (($smtp['host'] ?? '') === 'smtp.gmail.com' && (string) ($smtp['username'] ?? '') !== (string) config('mail.from.address')) {
            $this->warn('Gmail only sends "From" the logged-in address (or its aliases). From and Username differ.');
        }
        if (config('queue.default') === 'sync') {
            $this->warn('QUEUE_CONNECTION is "sync" — emails are sent during the web request (no worker needed).');
        }

        $this->line('');
        $this->info('2) Emails waiting in the queue');
        if (config('queue.default') === 'database' && Schema::hasTable('jobs')) {
            $rows = DB::table('jobs')->selectRaw('queue, COUNT(*) as waiting, MIN(created_at) as oldest, MAX(attempts) as max_attempts')->groupBy('queue')->get();
            if ($rows->isEmpty()) {
                $this->line('   Nothing waiting — every queued email has been picked up by a worker.');
            } else {
                $this->table(['Queue', 'Waiting', 'Oldest (age)', 'Max attempts'], $rows->map(fn ($r) => [
                    $r->queue, $r->waiting, now()->diffForHumans(\Carbon\Carbon::createFromTimestamp((int) $r->oldest), true), $r->max_attempts,
                ])->all());
                $this->warn('   Jobs that sit here for minutes mean NO worker is processing that queue.');
                $this->line('   Check: ps aux | grep "queue:work"  (it must include --queue=emails,default and the right connection)');
            }
        } else {
            $this->line('   (Queue connection is "' . config('queue.default') . '" — waiting jobs are not in the database table.)');
        }

        $this->line('');
        $this->info('3) Most recent failed emails (last 7 days)');
        if (Schema::hasTable('failed_jobs')) {
            $failed = DB::table('failed_jobs')->where('failed_at', '>=', now()->subDays(7))->orderByDesc('failed_at')->limit(8)->get();
            if ($failed->isEmpty()) {
                $this->line('   None in the last 7 days.');
            }
            foreach ($failed as $f) {
                $payload = json_decode($f->payload, true);
                $name = $payload['displayName'] ?? '?';
                $firstLine = strtok((string) $f->exception, "\n");
                $this->line("   [{$f->failed_at}] {$f->connection}@{$f->queue}  " . class_basename($name));
                $this->line('      ' . mb_substr($firstLine, 0, 300));
            }
        }

        if ($this->option('no-send')) {
            return self::SUCCESS;
        }

        $this->line('');
        $this->info("4) Test emails to {$to}");
        try {
            $t = microtime(true);
            Mail::raw('Learnexity mail test 1/3 — sent directly (no queue).', fn ($m) => $m->to($to)->subject('Learnexity test 1/3 — direct'));
            $this->line('   Direct send: OK (' . round(microtime(true) - $t, 1) . 's)');
        } catch (\Throwable $e) {
            $this->error('   Direct send FAILED: ' . mb_substr($e->getMessage(), 0, 400));
            $this->line('   → The mail server login/settings are wrong. Fix .env MAIL_* then: php artisan config:clear && php artisan config:cache && php artisan queue:restart');
        }
        foreach (['emails', 'default'] as $q) {
            try {
                Mail::to($to)->queue((new \App\Mail\MailDoctorTestMail($q))->onQueue($q));
                $this->line("   Queued on \"{$q}\": OK — should arrive within a minute if a worker processes \"{$q}\".");
            } catch (\Throwable $e) {
                $this->error("   Queue \"{$q}\" FAILED: " . mb_substr($e->getMessage(), 0, 300));
            }
        }
        $this->line('');
        $this->line('Run this again in a minute: anything still "waiting" in section 2, or a new entry in section 3, shows exactly what is wrong.');

        return self::SUCCESS;
    }
}
