<?php

namespace App\Support;

use App\Models\EmailTemplate;

/**
 * On/off switches for the site's emails (Website CMS → Emails).
 *
 *  - Each email in EmailTemplateRegistry has its own switch (default on).
 *  - "Pause all emails" stops every switchable email at once. Emails the
 *    admin sends by clicking a button (webinar joining link / recording)
 *    still go out — clicking "send" is a deliberate choice.
 *  - Sign-up verification and payment confirmations can never be switched
 *    off (password-reset emails aren't in the list at all, so they always send).
 *
 * Enforced in App\Mail\Concerns\UsesEmailTemplate::send(), so it applies to
 * emails sent right away and to queued ones alike.
 */
class EmailSwitches
{
    /** Needed for accounts and payments to work — always sent. */
    public const ALWAYS_ON = ['registration_link', 'registration_otp', 'payment_confirmation'];

    /** Sent when an admin clicks a send button — not affected by "Pause all". */
    public const ADMIN_SENT = ['tv_join_link', 'tv_recording'];

    /** email_templates row that stores the "Pause all emails" switch. */
    public const MASTER_KEY = '_pause_all_emails';

    public static function isLocked(string $key): bool
    {
        return in_array($key, self::ALWAYS_ON, true);
    }

    /** This email's own switch (true unless the admin turned it off). */
    public static function isEnabled(string $key): bool
    {
        if (self::isLocked($key)) return true;
        $row = EmailTemplate::forKey($key);
        return ! ($row && $row->enabled === false);
    }

    /** True while "Pause all emails" is on. */
    public static function allPaused(): bool
    {
        $row = EmailTemplate::forKey(self::MASTER_KEY);
        return (bool) ($row && $row->enabled === false);
    }

    /** Should this email actually be sent right now? */
    public static function allows(string $key): bool
    {
        if (self::isLocked($key)) return true;
        if (! self::isEnabled($key)) return false;
        if (self::allPaused() && ! in_array($key, self::ADMIN_SENT, true)) return false;
        return true;
    }
}
