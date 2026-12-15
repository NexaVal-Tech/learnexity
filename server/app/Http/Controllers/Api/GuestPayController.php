<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\User\CourseEnrollmentController;
use App\Http\Controllers\Api\User\ScholarshipController;
use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\CourseEnrollment;
use App\Models\User;
use App\Support\PayLink;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;

/**
 * Pay without logging in — /api/pay/{token}/…
 *
 * Every action re-validates the signed token (App\Support\PayLink), then
 * acts as that student for THIS request only (no session, no JWT is ever
 * issued) and hands over to the exact same controller code the logged-in
 * payment page uses, so pricing, scholarships, installments and webhooks
 * behave identically. Everything is pinned to the one course in the token:
 * the client can never pick a different enrollment, course or user.
 */
class GuestPayController extends Controller
{
    /** GET /api/pay/{token} — what the pay page needs to render. */
    public function show(Request $request, string $token): JsonResponse
    {
        [$ctx, $error] = $this->context($token, allowExpired: true);
        if ($error) return $error;
        [$user, $course, $link] = $ctx;

        $base = [
            'course'     => ['course_id' => $course->course_id, 'title' => $course->title],
            'expires_at' => date(DATE_ATOM, $link['expires_at']),
        ];

        if ($link['expired']) {
            return response()->json($base + ['status' => 'expired'], 410);
        }

        $enrollment = $this->enrollment($user, $course);

        if ($enrollment && $enrollment->payment_status === 'completed') {
            return response()->json($base + ['status' => 'paid', 'first_name' => $this->firstName($user), 'user_id' => $user->id]);
        }

        // No enrollment yet (e.g. scholarship award link) → create it the same
        // way /user/payment/start does: default track, one-time.
        if (! $enrollment) {
            $this->actAs($user);
            $track = $course->offers_group_mentorship ? 'group_mentorship'
                : ($course->offers_one_on_one ? 'one_on_one'
                : ($course->offers_intermediate ? 'intermediate' : 'self_paced'));
            app(CourseEnrollmentController::class)->enroll(
                Request::create('/', 'POST', ['learning_track' => $track, 'payment_type' => 'onetime']),
                $course->course_id
            );
            $enrollment = $this->enrollment($user, $course);
            if (! $enrollment) {
                return response()->json(['status' => 'error', 'message' => 'We could not prepare your payment. Please contact support.'], 422);
            }
            if ($enrollment->payment_status === 'completed') {
                return response()->json($base + ['status' => 'paid', 'first_name' => $this->firstName($user), 'user_id' => $user->id]);
            }
        }

        $enrollment->updateAccessStatus();

        return response()->json($base + [
            'status'     => 'ok',
            // The student's own details — the link was emailed to this address.
            'user'       => ['id' => $user->id, 'name' => (string) $user->name, 'email' => (string) $user->email],
            'enrollment' => $enrollment->fresh(),
        ]);
    }

    /** POST /api/pay/{token}/enroll — price sync when track / payment type changes. */
    public function enroll(Request $request, string $token)
    {
        [$ctx, $error] = $this->context($token);
        if ($error) return $error;
        [$user, $course] = $ctx;
        $this->actAs($user);

        return app(CourseEnrollmentController::class)->enroll($this->only($request, ['learning_track', 'payment_type', 'screening']), $course->course_id);
    }

    /** POST /api/pay/{token}/screening */
    public function screening(Request $request, string $token)
    {
        [$ctx, $error] = $this->context($token);
        if ($error) return $error;
        [$user, $course] = $ctx;
        $enrollment = $this->enrollment($user, $course);
        if (! $enrollment) return response()->json(['message' => 'Enrollment not found'], 404);
        $this->actAs($user);

        return app(CourseEnrollmentController::class)->submitDeepTechScreening(
            $this->only($request, ['has_laptop', 'has_programming_knowledge', 'reliable_internet']),
            $enrollment->id
        );
    }

    /** GET /api/pay/{token}/scholarship */
    public function scholarship(string $token)
    {
        [$ctx, $error] = $this->context($token);
        if ($error) return $error;
        [$user, $course] = $ctx;
        $this->actAs($user);

        return app(ScholarshipController::class)->getForCourse($course->course_id);
    }

    /** POST /api/pay/{token}/stripe-checkout */
    public function stripeCheckout(Request $request, string $token)
    {
        [$ctx, $error] = $this->context($token);
        if ($error) return $error;
        [$user, $course] = $ctx;
        $enrollment = $this->enrollment($user, $course);
        if (! $enrollment || $enrollment->payment_status === 'completed') {
            return response()->json(['error' => 'Nothing to pay for this course.'], 422);
        }
        $this->actAs($user);

        $inner = $this->only($request, ['learning_track', 'payment_type', 'hours']);
        $inner->merge(['enrollment_id' => $enrollment->id, 'currency' => 'usd']);
        // Tells StripeController to send the student back to the pay page
        // (not the logged-in dashboard) after checkout. Server-side only.
        $inner->attributes->set('guest_pay_token', $token);

        return app(StripeController::class)->createCheckoutSession($inner);
    }

    /** POST /api/pay/{token}/stripe-verify {session_id} */
    public function stripeVerify(Request $request, string $token)
    {
        [$ctx, $error] = $this->context($token, allowExpired: true);
        if ($error) return $error;
        [$user] = $ctx;
        $this->actAs($user);

        return app(StripeController::class)->verifySession($this->only($request, ['session_id']));
    }

    /** POST /api/pay/{token}/verify-payment {reference} — Paystack */
    public function verifyPaystack(Request $request, string $token)
    {
        [$ctx, $error] = $this->context($token, allowExpired: true);
        if ($error) return $error;
        [$user, $course] = $ctx;
        $enrollment = $this->enrollment($user, $course);
        if (! $enrollment) return response()->json(['message' => 'Enrollment not found'], 404);
        $this->actAs($user);

        $ref = (string) $request->input('reference', '');
        if (! preg_match('/^[A-Za-z0-9_.=-]{6,100}$/', $ref)) {
            return response()->json(['message' => 'Invalid reference'], 422);
        }

        return app(CourseEnrollmentController::class)->verifyPaymentStatus(
            Request::create('/', 'POST', ['reference' => $ref]),
            $enrollment->id
        );
    }

    // ── Helpers ─────────────────────────────────────────────────────────

    /** @return array{0: array{0: User, 1: Course, 2: array}|null, 1: JsonResponse|null} */
    private function context(string $token, bool $allowExpired = false): array
    {
        $link = PayLink::parse($token);
        if (! $link) {
            return [null, response()->json(['status' => 'invalid', 'message' => 'This payment link is not valid.'], 404)];
        }

        $user   = User::find($link['user_id']);
        $course = Course::where('course_id', $link['course_id'])->first();
        if (! $user || ! $course) {
            return [null, response()->json(['status' => 'invalid', 'message' => 'This payment link is no longer valid.'], 404)];
        }

        if ($link['expired'] && ! $allowExpired) {
            return [null, response()->json([
                'status' => 'expired',
                'message' => 'This payment link has expired. Please log in to complete your payment.',
                'course' => ['course_id' => $course->course_id, 'title' => $course->title],
            ], 410)];
        }

        return [[$user, $course, $link], null];
    }

    private function enrollment(User $user, Course $course): ?CourseEnrollment
    {
        return CourseEnrollment::where('user_id', $user->id)
            ->where('course_id', $course->course_id)
            ->orderByDesc('id')
            ->first();
    }

    /** Authenticate as the link's student for this request only. */
    private function actAs(User $user): void
    {
        Auth::setUser($user);
        Auth::guard('api')->setUser($user);
        Log::info('🔗 Guest pay link used', ['user_id' => $user->id]);
    }

    /** A fresh request carrying only whitelisted input keys. */
    private function only(Request $request, array $keys): Request
    {
        $inner = Request::create('/', 'POST', $request->only($keys));
        $inner->server->set('REMOTE_ADDR', $request->ip());
        return $inner;
    }

    private function firstName(User $user): string
    {
        return explode(' ', trim((string) $user->name))[0] ?? '';
    }
}
