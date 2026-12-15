<?php
// FILE: app/Jobs/SendPendingPaymentNudgeJob.php

namespace App\Jobs;

use App\Models\User;
use App\Models\Course;
use App\Models\CourseEnrollment;
use App\Models\EmailSequenceLog;
use App\Mail\PendingPaymentNudgeMail;
use App\Services\PricingService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

/**
 * Runs daily (via scheduler).
 *
 * Finds every enrollment that is:
 *  - payment_status = 'pending'
 *  - created at least 1 day ago (so the user has had a chance to pay)
 *  - not older than 14 days (after that we stop nudging — they're gone)
 *
 * Sends one email per day per enrollment, cycling through copy variants
 * for days 1, 2, 3 and repeating variant 3 thereafter.
 */
class SendPendingPaymentNudgeJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): void
    {
        Log::info('💳 [PendingNudge] Starting pending payment nudge dispatch');

        $enrollments = CourseEnrollment::where('payment_status', 'pending')
            // An admin already granted access → no "complete your payment" nags.
            ->where(fn ($q) => $q->whereNull('access_manually_granted')->orWhere('access_manually_granted', false))
            ->where('enrollment_date', '<=', now()->subDay())       // at least 1 day old
            ->where('enrollment_date', '>=', now()->subDays(14))    // stop after 14 days
            ->get();

        $sent    = 0;
        $skipped = 0;

        foreach ($enrollments as $enrollment) {
            $userId = $enrollment->user_id;
            $emailKey = "pending_payment_nudge_{$enrollment->id}";

            // One nudge per enrollment per day
            if (EmailSequenceLog::sentTodayFor($userId, $emailKey)) {
                $skipped++;
                continue;
            }

            $user = User::find($userId);
            if (!$user) continue;

            // ── Re-sync pricing before emailing ──────────────────────────────
            // The enrollment row can go stale: a user enrolls at the full
            // course price, then later applies for and is awarded the
            // full-tuition scholarship. The stored total_amount would still
            // be the old course price until they revisit the payment page.
            // Recompute via the same PricingService used everywhere else and,
            // if a registration-fee scholarship now applies, persist it here
            // too so the enrollment record — and every future email/charge —
            // reflects the registration fee, not the original price.
            $course = Course::where('course_id', $enrollment->course_id)->first();
            if ($course) {
                $pricing = PricingService::calculate(
                    $user,
                    $course,
                    $enrollment->currency ?? 'USD',
                    $enrollment->learning_track ?? 'self_paced',
                    $enrollment->payment_type ?? 'onetime'
                );

                if (
                    $pricing['is_registration_fee'] &&
                    (float) $pricing['amount'] > 0 && // never sync to an unset (0) fee
                    (
                        !$enrollment->is_registration_fee ||
                        (float) $enrollment->total_amount !== (float) $pricing['amount']
                    )
                ) {
                    $enrollment->update([
                        'total_amount'        => $pricing['amount'],
                        'installment_amount'  => $pricing['installment_amount'],
                        'total_installments'  => $pricing['total_installments'],
                        'payment_type'        => $pricing['payment_type'],
                        'is_registration_fee' => true,
                        'scholarship_id'      => $pricing['scholarship']->id,
                    ]);
                    $enrollment->refresh();

                    Log::info('🎓 [PendingNudge] Synced stale enrollment to registration fee', [
                        'enrollment_id' => $enrollment->id,
                        'amount'        => $pricing['amount'],
                    ]);
                }
            }

            // How many nudge emails have we sent for this enrollment so far?
            $nudgesSent = EmailSequenceLog::countSent($userId, $emailKey);
            $nudgeDay   = $nudgesSent + 1;   // 1-based day counter

            // NOTE: was '/user/courses/payment/' — that route doesn't exist
            // (the real page is frontend/pages/user/payment/[EnrollmentId].tsx,
            // i.e. '/user/payment/{id}'), so every nudge email's CTA button
            // was a dead link. Matches the URL used by InstallmentPaymentReminder
            // and the Stripe checkout success/cancel URLs.
            // Private 14-day pay link — opens checkout without logging in.
            $paymentUrl = \App\Support\PayLink::url((int) $enrollment->user_id, (string) $enrollment->course_id);

            try {
                Mail::to($user->email)->queue(
                    new PendingPaymentNudgeMail($user, $enrollment, $nudgeDay, $paymentUrl)
                );

                EmailSequenceLog::record($userId, $emailKey, $enrollment->course_id, [
                    'enrollment_id' => $enrollment->id,
                    'nudge_day'     => $nudgeDay,
                ]);

                $sent++;

                Log::info('✅ [PendingNudge] Email queued', [
                    'user_id'       => $userId,
                    'enrollment_id' => $enrollment->id,
                    'nudge_day'     => $nudgeDay,
                ]);
            } catch (\Exception $e) {
                Log::error('❌ [PendingNudge] Failed', [
                    'user_id'       => $userId,
                    'enrollment_id' => $enrollment->id,
                    'error'         => $e->getMessage(),
                ]);
            }
        }

        Log::info("✅ [PendingNudge] Done. Sent: {$sent}, Skipped: {$skipped}");
    }
}