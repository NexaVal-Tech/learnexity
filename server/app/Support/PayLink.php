<?php

namespace App\Support;

/**
 * Private "pay without logging in" links.
 *
 *   https://learnexity.org/pay/<token>
 *
 * The token names ONE student and ONE course and expires after
 * config('app.pay_link_days') days (14 by default). It is signed with an
 * HMAC derived from APP_KEY, so it can't be forged or edited (changing the
 * course or user id breaks the signature). It does NOT log anyone in: it
 * only allows paying for that one course on that student's account — the
 * guest endpoints (GuestPayController) never expose anything else.
 */
class PayLink
{
    public static function days(): int
    {
        return max(1, (int) config('app.pay_link_days', 14));
    }

    public static function token(int $userId, string $courseId, ?int $days = null): string
    {
        $exp     = now()->addDays($days ?? self::days())->timestamp;
        $payload = self::b64($userId . '|' . $courseId . '|' . $exp);
        return $payload . '.' . self::sig($payload);
    }

    public static function url(int $userId, string $courseId): string
    {
        $front = rtrim((string) (config('app.frontend_url') ?: 'https://learnexity.org'), '/');
        return $front . '/pay/' . self::token($userId, $courseId);
    }

    /**
     * @return array{user_id:int, course_id:string, expires_at:int, expired:bool}|null
     *         null when the token is malformed or the signature is wrong.
     */
    public static function parse(string $token): ?array
    {
        if (strlen($token) > 300 || ! preg_match('/^[A-Za-z0-9_-]{8,240}\.[A-Za-z0-9_-]{43}$/', $token)) {
            return null;
        }
        [$payload, $sig] = explode('.', $token, 2);
        if (! hash_equals(self::sig($payload), $sig)) {
            return null;
        }

        $raw   = self::unb64($payload);
        $parts = $raw === null ? [] : explode('|', $raw);
        if (count($parts) !== 3) return null;
        [$uid, $courseId, $exp] = $parts;
        if (! ctype_digit($uid) || ! ctype_digit($exp)) return null;
        if (! preg_match('/^[A-Za-z0-9_-]{1,120}$/', $courseId)) return null;

        return [
            'user_id'    => (int) $uid,
            'course_id'  => $courseId,
            'expires_at' => (int) $exp,
            'expired'    => (int) $exp < time(),
        ];
    }

    private static function sig(string $payload): string
    {
        $key = hash('sha256', 'learnexity-paylink|' . (string) config('app.key'), true);
        return self::b64(hash_hmac('sha256', $payload, $key, true));
    }

    private static function b64(string $s): string
    {
        return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
    }

    private static function unb64(string $s): ?string
    {
        $out = base64_decode(strtr($s, '-_', '+/'), true);
        return $out === false ? null : $out;
    }
}
