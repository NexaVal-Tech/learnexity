<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Consultation;
use App\Services\ConsultationPaymentService;
use App\Mail\PaymentConfirmation;
use App\Mail\AdminNewStudentMail;
use App\Models\CourseEnrollment;
use App\Models\Scholarship;
use App\Services\ReferralCommissionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Stripe\Stripe;
use Stripe\Checkout\Session;
use Stripe\Webhook;

class StripeController extends Controller
{
    public function __construct()
    {
        Stripe::setApiKey(config('services.stripe.secret'));
    }

    /**
     * Create Stripe Checkout Session
     */
    public function createCheckoutSession(Request $request)
    {
        $validated = $request->validate([
            'enrollment_id' => 'required|integer',
            'learning_track' => 'required|in:one_on_one,group_mentorship,self_paced,intermediate',
            'payment_type'   => 'required|in:onetime,installment',
            'currency'       => 'required|in:usd',
            'scholarship_id' => 'nullable|integer', 
            // ✅ amount removed — we calculate it server-side
        ]);

        try {
            $enrollment = CourseEnrollment::findOrFail($validated['enrollment_id']);

            if ($enrollment->user_id !== auth()->id()) {
                return response()->json(['error' => 'Unauthorized'], 403);
            }

            $course = $enrollment->course;
            $track  = $validated['learning_track'];
            $type   = $validated['payment_type'];
            $user   = auth()->user();

            // ✅ Server-side price calculation — same engine as the enroll()
            // endpoint (App\Services\PricingService), so Stripe always
            // charges exactly what the enrollment record says is owed.
            // Scholarship eligibility is looked up independently here (by
            // user + course), never trusted from client input.
            $pricing = \App\Services\PricingService::calculate($user, $course, 'USD', $track, $type);

            $basePrice   = $pricing['amount'];
            $scholarship = $pricing['scholarship'];
            $type        = $pricing['payment_type']; // forced 'onetime' if registration-fee

            // Hourly multiplier only applies to the non-scholarship track price —
            // a registration-fee payer pays the flat fee regardless of hours.
            $hours = (int) ($request->input('hours', 1));
            if (!$pricing['is_registration_fee'] && $track === 'one_on_one' && $hours > 1) {
                $basePrice = $basePrice * min($hours, 20); // cap at 20 for safety
            }

            if ($scholarship) {
                Log::info('🎓 Registration-fee pricing applied (Stripe)', [
                    'scholarship_id' => $scholarship->id,
                    'amount'         => $basePrice,
                ]);
            }

            if ($basePrice <= 0) {
                return response()->json(['error' => 'Invalid course price configuration.'], 422);
            }

            $amountInCents = (int) round($basePrice * 100);

            if ($amountInCents <= 0) {
                return response()->json(['error' => 'Calculated amount is invalid.'], 422);
            }

            $trackNames = [
                'one_on_one'       => 'One-on-One Coaching',
                'group_mentorship' => 'Live Classes',
                'self_paced'       => 'Self-Paced Learning',
                'intermediate'     => 'Career Accelerator',
            ];

            // Guest pay links (/pay/{token}) return to the pay page instead of
            // the logged-in dashboard. Set server-side by GuestPayController only.
            $front      = rtrim((string) config('app.frontend_url'), '/');
            $guestToken = $request->attributes->get('guest_pay_token');
            $successUrl = $guestToken
                ? $front . '/pay/' . $guestToken . '?status=success&session_id={CHECKOUT_SESSION_ID}'
                : $front . '/user/payment/success?session_id={CHECKOUT_SESSION_ID}';
            $cancelUrl  = $guestToken
                ? $front . '/pay/' . $guestToken
                : $front . '/user/payment/' . $enrollment->id;

            $session = Session::create([
                'payment_method_types' => ['card'],
                'line_items' => [[
                    'price_data' => [
                        'currency'     => 'usd',
                        'product_data' => [
                            'name'        => $course->title,
                            'description' => $trackNames[$track] .
                                ($type === 'installment' ? ' (Installment 1 of ' . $pricing['total_installments'] . ')' : ''),
                        ],
                        'unit_amount' => $amountInCents,
                    ],
                    'quantity' => 1,
                ]],
                'mode'          => 'payment',
                'success_url'   => $successUrl,
                'cancel_url'    => $cancelUrl,
                'customer_email' => auth()->user()->email,
                'metadata'      => [
                    'enrollment_id' => $enrollment->id,
                    'scholarship_id' => $scholarship?->id,
                    'course_id'     => $course->id,
                    'course_name'   => $course->title,
                    'user_id'       => auth()->id(),
                    'learning_track' => $track,
                    'payment_type'  => $type,
                    'currency'      => 'USD',
                ],
            ]);

            Log::info('Stripe checkout session created', [
                'session_id'    => $session->id,
                'enrollment_id' => $enrollment->id,
            ]);

            return response()->json([
                'id'  => $session->id,
                'url' => $session->url,
            ]);

        } catch (\Exception $e) {
            Log::error('Failed to create Stripe session', ['error' => $e->getMessage()]);
            return response()->json([
                'error' => 'Payment initialization failed. Please try again.'
            ], 500);
        }
    }

    /**
     * Handle Stripe Webhook
     */
    public function handleWebhook(Request $request)
    {
        $payload = $request->getContent();
        $sigHeader = $request->header('Stripe-Signature');
        $webhookSecret = config('services.stripe.webhook_secret');

        try {
            $event = Webhook::constructEvent($payload, $sigHeader, $webhookSecret);

            Log::info('🔔 Stripe webhook received', [
                'event_type' => $event->type,
                'event_id' => $event->id,
            ]);

            // Handle checkout.session.completed
            if ($event->type === 'checkout.session.completed') {
                $session = $event->data->object;
                $metadata = $session->metadata;

                // ── Learnexity TV webinar (Premium Career Pass) ─────────
                if (($metadata->type ?? null) === 'tv_webinar') {
                    $regId = $metadata->tv_registration_id ?? null;
                    $reg = $regId
                        ? \App\Models\TvRegistration::find($regId)
                        : \App\Models\TvRegistration::where('transaction_id', $session->id)->first();
                    if ($reg && ($session->payment_status ?? 'paid') === 'paid') {
                        \App\Services\TvWebinarService::markPaid($reg, $session->amount_total / 100, $session->payment_intent ?? $session->id, 'stripe', 'USD');
                        Log::info('✅ TV webinar pass paid via Stripe webhook', ['registration_id' => $reg->id]);
                    } else {
                        Log::warning('⚠️ TV webinar webhook: registration not found or unpaid', ['session_id' => $session->id]);
                    }
                    return response()->json(['status' => 'success'], 200);
                }

                if (($metadata->type ?? null) === 'consultation') {
                    $consultationId = $metadata->consultation_id ?? null;
                    $consultation = $consultationId ? Consultation::find($consultationId) : null;

                    if ($consultation) {
                        $amountPaid = $session->amount_total / 100;
                        ConsultationPaymentService::markPaid(
                            $consultation,
                            $amountPaid,
                            $session->payment_intent ?? $session->id,
                            'stripe'
                        );
                        Log::info('✅ Consultation paid via Stripe webhook', ['consultation_id' => $consultation->id]);
                    } else {
                        Log::warning('⚠️ Consultation webhook: consultation not found', ['session_id' => $session->id]);
                    }

                    return response()->json(['status' => 'success'], 200);
                }

                $enrollmentId = $metadata->enrollment_id ?? null;
                $learningTrack = $metadata->learning_track ?? null;
                $paymentType = $metadata->payment_type ?? 'onetime';

                if (!$enrollmentId) {
                    Log::warning('⚠️ No enrollment_id in Stripe webhook metadata');
                    return response()->json(['status' => 'no_enrollment_id'], 200);
                }

                $enrollment = CourseEnrollment::find($enrollmentId);

                if (!$enrollment) {
                    Log::error('❌ Enrollment not found', ['enrollment_id' => $enrollmentId]);
                    return response()->json(['status' => 'enrollment_not_found'], 404);
                }

                // Prevent duplicate processing
                if ($enrollment->payment_status === 'completed' && $paymentType === 'onetime') {
                    Log::info('ℹ️ Payment already completed', ['enrollment_id' => $enrollmentId]);
                    return response()->json(['status' => 'already_completed'], 200);
                }

                $amountPaid = $session->amount_total / 100; // Convert from cents

                $updateData = [
                    'transaction_id' => $session->payment_intent,
                ];

                if ($learningTrack && in_array($learningTrack, ['one_on_one', 'group_mentorship', 'self_paced', 'intermediate'])) {
                    $updateData['learning_track'] = $learningTrack;
                }

                // Handle payment based on type
                if ($paymentType === 'onetime') {
                    $updateData['payment_status'] = 'completed';
                    $updateData['payment_date'] = now();
                    $updateData['amount_paid'] = $amountPaid;
                    $updateData['has_access'] = true;

                    Log::info('💰 Processing one-time payment (Stripe)', [
                        'amount' => $amountPaid,
                        'currency' => 'USD'
                    ]);
                } else {
                    // Installment payment
                    $updateData['installments_paid'] = ($enrollment->installments_paid ?? 0) + 1;
                    $updateData['amount_paid'] = ($enrollment->amount_paid ?? 0) + $amountPaid;
                    $updateData['has_access'] = true;
                    $updateData['last_installment_paid_at'] = now();

                    if ($updateData['installments_paid'] >= $enrollment->total_installments) {
                        $updateData['payment_status'] = 'completed';
                        $updateData['next_payment_due'] = null;
                    } else {
                        $updateData['next_payment_due'] = now()->addWeeks(4);
                    }

                    Log::info('📅 Processing installment payment (Stripe)', [
                        'installment_number' => $updateData['installments_paid'],
                        'total_installments' => $enrollment->total_installments,
                        'amount' => $amountPaid,
                    ]);

                    // Record installment payment
                    \DB::table('installment_payments')->insert([
                        'enrollment_id' => $enrollment->id,
                        'installment_number' => $updateData['installments_paid'],
                        'amount' => $amountPaid,
                        'currency' => 'USD',
                        'status' => 'completed',
                        'transaction_id' => $session->payment_intent,
                        'paid_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                $enrollment->update($updateData);

                $scholarshipId = $metadata->scholarship_id ?? null;
                if ($scholarshipId) {
                    Scholarship::find($scholarshipId)?->markAsUsed($enrollment->id);
                }

                // ── Refer & Earn: credit the referrer 10% of this payment ──
                // No-op if this student wasn't referred, or was already
                // credited on an earlier payment (e.g. a prior installment).
                ReferralCommissionService::creditReferrerForPayment($enrollment->user_id, $amountPaid);

                Log::info('✅ Payment completed via Stripe webhook', [
                    'enrollment_id' => $enrollmentId,
                    'course_name' => $enrollment->course_name,
                    'learning_track' => $enrollment->learning_track,
                    'amount' => $amountPaid,
                ]);

                // Send confirmation email
                try {
                    $user = $enrollment->user;
                    if ($user && $user->email) {
                        Mail::to($user->email)->send(new PaymentConfirmation($enrollment, $amountPaid));
                        Log::info('✅ Confirmation email sent', ['user_email' => $user->email]);
                    }
                } catch (\Exception $e) {
                    Log::error('❌ Failed to send confirmation email', [
                        'error' => $e->getMessage()
                    ]);
                }

                // ── Notify admin of the payment ────────────────────────────
                try {
                    $adminEmail = config('app.admin_notification_email');
                    if ($adminEmail) {
                        $isFullyPaid = $enrollment->payment_status === 'completed';
                        if ($paymentType === 'onetime') {
                            $subject = 'Payment Received - ' . $enrollment->course_name . ' - ' . $enrollment->user->name;
                        } elseif ($isFullyPaid) {
                            $subject = 'Final Installment Paid - ' . $enrollment->course_name . ' - ' . $enrollment->user->name;
                        } else {
                            $subject = 'Installment Payment Received - ' . $enrollment->course_name . ' - ' . $enrollment->user->name;
                        }

                        Mail::to($adminEmail)->queue(
                            new AdminNewStudentMail($enrollment->user, $enrollment, null, $subject)
                        );
                        Log::info('✅ Admin payment notification sent', [
                            'admin_email' => $adminEmail,
                            'course_name' => $enrollment->course_name,
                        ]);
                    } else {
                        Log::warning('⚠️ ADMIN_NOTIFICATION_EMAIL not set — admin payment notification skipped');
                    }
                } catch (\Exception $e) {
                    Log::error('❌ Failed to send admin payment notification', [
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            return response()->json(['status' => 'success'], 200);

        } catch (\UnexpectedValueException $e) {
            Log::error('❌ Invalid Stripe webhook signature', [
                'error' => $e->getMessage()
            ]);
            return response()->json(['error' => 'Invalid signature'], 400);
        } catch (\Exception $e) {
            Log::error('❌ Stripe webhook processing failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            return response()->json(['error' => 'Webhook processing failed'], 500);
        }
    }

    /**
     * Verify Stripe payment session
     */
    public function verifySession(Request $request)
    {
        $validated = $request->validate([
            'session_id' => 'required|string',
        ]);

        try {
            $session = Session::retrieve($validated['session_id']);
            
            if ($session->payment_status === 'paid') {
                $metadata = $session->metadata;
                $enrollmentId = $metadata->enrollment_id ?? null;

                if ($enrollmentId) {
                    $enrollment = CourseEnrollment::find($enrollmentId);

                    if (!$enrollment || $enrollment->user_id !== auth()->id()) {
                        return response()->json(['error' => 'Unauthorized'], 403);
                    }
                    
                    return response()->json([
                        'status' => 'success',
                        'payment_status' => $session->payment_status,
                        'enrollment' => $enrollment,
                    ]);
                }
            }

            return response()->json([
                'status' => 'pending',
                'payment_status' => $session->payment_status,
            ]);

        } catch (\Exception $e) {
            Log::error('❌ Failed to verify Stripe session', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'error' => 'Failed to verify payment'
            ], 500);
        }
    }
}