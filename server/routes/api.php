<?php

use App\Models\Consultation;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\User\AuthController;
use App\Http\Controllers\Api\User\CourseController;
use App\Http\Controllers\Api\User\CourseEnrollmentController;
use App\Http\Controllers\Api\User\TrackUpgradeController;
use App\Http\Controllers\Api\User\UserProfileController;
use App\Http\Controllers\Api\User\UserSettingsController;
use App\Http\Controllers\Api\User\OnboardingController;
use App\Http\Controllers\Api\PaystackWebhookController;
use App\Http\Controllers\Api\StripeController;
use App\Http\Controllers\Api\KidsStripeController;
use App\Http\Controllers\Api\KidsPaystackController;
use App\Http\Controllers\Api\CourseResourcesController;
use App\Http\Controllers\Api\AdminCourseResourcesController;
use App\Http\Controllers\Api\AdminDashboardController;
use App\Http\Controllers\Api\AdminStudentController;
use App\Http\Controllers\Api\AdminCourseController;
use App\Http\Controllers\Api\AdminCourseGroupController;
use App\Http\Controllers\Api\AdminCourseDetailsController;
use App\Http\Controllers\Api\AdminRegistrationFeeController;
use App\Http\Controllers\Api\ReferralController;
use App\Http\Controllers\Api\PayoutController;
use App\Services\LocationService;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\Hash;
use App\Models\User;
use Illuminate\Http\Request;
use App\Http\Controllers\Api\User\ScholarshipController;
use App\Http\Controllers\Api\AdminKidsController;
use App\Http\Controllers\Api\AdminReferralController;
use App\Http\Controllers\Api\AdminPayoutController;
use App\Http\Controllers\Api\CmsController;
use App\Http\Controllers\Api\AdminCmsController;
use App\Http\Controllers\Api\AdminCmsMediaController;
use App\Http\Controllers\Api\AdminScholarshipController;
use App\Http\Controllers\Api\BadgeController;
use App\Http\Controllers\Api\CertificateController;
use App\Http\Controllers\Api\AdminBadgeController;
use App\Http\Controllers\Api\AdminCertificateController;
use App\Http\Controllers\Api\AdminActivityLogController;
use App\Http\Controllers\Api\AdminCertificateBadgeGeneratorController;
use App\Http\Controllers\Api\CertificateBadgeGeneratorPublicController;
use App\Http\Controllers\Api\AdminAttendingFlyerController;
use App\Http\Controllers\Api\AttendingFlyerPublicController;

// ── NEW: Instructor + Student Project imports ──────────────────────────────
use App\Http\Controllers\Api\Instructor\InstructorAuthController;
use App\Http\Controllers\Api\Instructor\InstructorCourseController;
use App\Http\Controllers\Api\AdminInstructorController;
use App\Http\Controllers\Api\User\StudentProjectController;

// Consultation

use App\Http\Controllers\Api\ConsultationController;
use App\Http\Controllers\Api\AdminConsultationController;
use App\Http\Controllers\Api\ConsultationPaymentController;

// =================== CURRENCY DETECTION =================== //

Route::get('/detect-currency', function () {
    $locationInfo = LocationService::getLocationInfo();
    return response()->json([
        'currency'     => $locationInfo['currency'],
        'symbol'       => $locationInfo['symbol'],
        'country'      => $locationInfo['country'],
        'country_code' => $locationInfo['country_code'],
        'ip'           => $locationInfo['ip'],
        'city'         => $locationInfo['city']   ?? null,
        'region'       => $locationInfo['region'] ?? null,
    ]);
});

// =================== REGISTRATION FEE (public read) =================== //

Route::get('/registration-fee', [AdminRegistrationFeeController::class, 'publicPricing']);

// =================== SCHOLARSHIP COUNTDOWN (public read) =================== //

Route::get('/scholarship-countdown', [App\Http\Controllers\Api\AdminScholarshipSettingController::class, 'publicDeadline']);

// =================== CERTIFICATE/BADGE GENERATOR (public) =================== //
// Self-serve, no login/payment gate — a visitor types their name and gets a
// personalized badge/certificate image rendered from an admin-configured
// template. Not tied to real course enrollment/completion.

Route::prefix('generator/{slug}')->group(function () {
    Route::get('/', [CertificateBadgeGeneratorPublicController::class, 'show']);
    Route::get('/badge', [CertificateBadgeGeneratorPublicController::class, 'badge']);
    Route::get('/certificate', [CertificateBadgeGeneratorPublicController::class, 'certificate']);
});

// =================== "I WILL BE ATTENDING" FLYER (public, one-off) =========== //
// No nav link — reachable only via its direct shareable URL. Rate-limited
// since /generate accepts an unauthenticated photo upload.

Route::prefix('attending-flyer/{slug}')->group(function () {
    Route::get('/', [AttendingFlyerPublicController::class, 'show']);
    Route::post('/generate', [AttendingFlyerPublicController::class, 'generate'])->middleware('throttle:20,1');
});

// =================== EMAIL VERIFICATION =================== //

Route::get('/email/verify/{id}/{hash}', function ($id, $hash, Request $request) {
    $user = User::find($id);
    $frontendUrl = env('FRONTEND_URL', 'http://localhost:3000');

    if (!$user) {
        return redirect($frontendUrl . '/user/auth/login?error=user_not_found');
    }
    if (!hash_equals($hash, sha1($user->getEmailForVerification()))) {
        return redirect($frontendUrl . '/user/auth/login?error=invalid_verification_link');
    }
    // The link must be the signed, unexpired one we emailed — not just a
    // guessable id + email hash.
    if (!$request->hasValidSignature()) {
        return redirect($frontendUrl . '/user/auth/login?error=invalid_verification_link&email=' . urlencode($user->email));
    }
    if ($user->hasVerifiedEmail()) {
        return redirect($frontendUrl . '/user/auth/login?verified=already&email=' . urlencode($user->email));
    }

    $user->markEmailAsVerified();
    return redirect($frontendUrl . '/user/auth/login?verified=success&email=' . urlencode($user->email));
})->name('verification.verify');

Route::post('/email/verification-notification', function (Request $request) {
    $request->user()->sendEmailVerificationNotification();
    return response()->json(['message' => 'Verification link resent.']);
})->middleware('jwt.auth')->name('verification.send');

// =================== AUTH ROUTES (throttle:auth — 10/min per IP) =================== //

Route::middleware('throttle:auth')->group(function () {
    // Route::post('/register', [AuthController::class, 'register']); ← REMOVE

    // ── Email sign-up by verification link (valid 24h) ──────────
    Route::post('/register/send-link',   [AuthController::class, 'sendRegistrationLink']);
    Route::post('/register/verify-link', [AuthController::class, 'verifyRegistrationLink']);
    Route::post('/register/complete',    [AuthController::class, 'completeRegistration']);

    Route::post('/login',                     [AuthController::class, 'login']);
    Route::post('/password/email',            [AuthController::class, 'sendResetLink']);
    Route::post('/password/reset',            [AuthController::class, 'resetPassword']);
    Route::post('/email/resend-verification', [AuthController::class, 'resendVerification'])->middleware('throttle:3,10');
    // Verify an older account with a 6-digit code from the login page
    Route::post('/email/login-verification/send',   [AuthController::class, 'sendLoginVerificationCode'])->middleware('throttle:5,10');
    Route::post('/email/login-verification/verify', [AuthController::class, 'verifyLoginCode'])->middleware('throttle:10,10');

    // Instructor auth
    Route::prefix('instructor')->group(function () {
        Route::post('/login',   [InstructorAuthController::class, 'login']);
        Route::post('/refresh', [InstructorAuthController::class, 'refresh']);
    });

    // Admin auth
    Route::prefix('admin')->group(function () {
        Route::post('/login',           [App\Http\Controllers\Api\AdminAuthController::class, 'login']);
        Route::post('/forgot-password', [App\Http\Controllers\Api\AdminAuthController::class, 'forgotPassword']);
        Route::post('/reset-password',  [App\Http\Controllers\Api\AdminAuthController::class, 'resetPassword']);
    });
});

// =================== WEBHOOK ROUTES (throttle:webhooks — no user IP throttle) =================== //

Route::middleware('throttle:webhooks')->group(function () {
    Route::post('/paystack/webhook', [PaystackWebhookController::class, 'handleWebhook']);
    Route::post('/stripe/webhook',   [StripeController::class, 'handleWebhook']);

    // Kids payment webhooks
    Route::post('/kids/stripe/webhook',   [KidsStripeController::class, 'webhook']);
    Route::post('/kids/paystack/webhook', [KidsPaystackController::class, 'webhook']);
});

// =================== GOOGLE OAUTH (no throttle — redirects, not brute-forceable) =================== //

Route::get('/auth/google/redirect', [App\Http\Controllers\Api\User\AuthController::class, 'redirectToGoogle']);
Route::get('/auth/google/callback', [App\Http\Controllers\Api\User\AuthController::class, 'handleGoogleCallback']);
Route::post('/auth/exchange-token', [App\Http\Controllers\Api\User\AuthController::class, 'exchangeOAuthToken'])
    ->middleware('oauth.csrf.disable');

// =================== REFERRAL VALIDATE (public, light throttle via api) =================== //

Route::middleware('throttle:api')->group(function () {
    Route::post('/referrals/validate', [ReferralController::class, 'validateReferralCode']);

    // Certificate download is deliberately public (shareable/verifiable link) —
    // it's keyed off an unguessable UUID, not a sequential id.
    Route::get('/certificates/{uid}/download', [CertificateController::class, 'download']);
});

// =================== GUEST PAY LINKS (no login — signed 14-day token) =================== //
// /pay/{token} on the website. The token pins one student + one course;
// see App\Support\PayLink and GuestPayController.
Route::middleware('throttle:guest-pay')->prefix('pay/{token}')
    ->where(['token' => '[A-Za-z0-9_.-]{20,300}'])
    ->group(function () {
        Route::get('/',                [\App\Http\Controllers\Api\GuestPayController::class, 'show']);
        Route::post('/enroll',         [\App\Http\Controllers\Api\GuestPayController::class, 'enroll']);
        Route::post('/screening',      [\App\Http\Controllers\Api\GuestPayController::class, 'screening']);
        Route::get('/scholarship',     [\App\Http\Controllers\Api\GuestPayController::class, 'scholarship']);
        Route::post('/stripe-checkout',[\App\Http\Controllers\Api\GuestPayController::class, 'stripeCheckout']);
        Route::post('/stripe-verify',  [\App\Http\Controllers\Api\GuestPayController::class, 'stripeVerify']);
        Route::post('/verify-payment', [\App\Http\Controllers\Api\GuestPayController::class, 'verifyPaystack']);
    });

// =================== PAYMENT ROUTES (jwt + throttle:payments — 10/min) =================== //

Route::middleware(['jwt.auth', 'throttle:payments'])->group(function () {
    Route::post('/create-stripe-checkout',                      [StripeController::class, 'createCheckoutSession']);
    Route::post('/stripe/verify-session',                       [StripeController::class, 'verifySession']);
    Route::post('/courses/{courseId}/enroll',                   [CourseEnrollmentController::class, 'enroll']);
    Route::patch('/courses/enrollments/{enrollmentId}/payment', [CourseEnrollmentController::class, 'updatePaymentStatus']);
    Route::post('/courses/enrollments/{enrollmentId}/verify-payment', [CourseEnrollmentController::class, 'verifyPaymentStatus']);
    Route::post('/courses/enrollments/{enrollmentId}/deep-tech-screening', [CourseEnrollmentController::class, 'submitDeepTechScreening']);
});

// =================== PROTECTED USER ROUTES (jwt + throttle:api — 120/min auth, 30/min guest) =================== //

Route::middleware(['jwt.auth', 'throttle:api'])->group(function () {

    Route::get('/me',      [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    // ── Onboarding / screening modal state ─────────────────────────────────
    Route::prefix('onboarding')->group(function () {
        Route::get('/status', [OnboardingController::class, 'status']);
    });

    // ── Badges & certificates (the learner's own) ───────────────────────────
    Route::get('/badges',       [BadgeController::class, 'mine']);
    Route::get('/badges/{userBadgeId}/download', [BadgeController::class, 'download']);
    Route::get('/certificates', [CertificateController::class, 'mine']);

    Route::prefix('user')->group(function () {
        Route::put('/intended-course',    [OnboardingController::class, 'setIntendedCourse']);
        Route::delete('/intended-course', [OnboardingController::class, 'clearIntendedCourse']);
    });

    Route::prefix('referrals')->group(function () {
        Route::get('/status', [ReferralController::class, 'checkStatus']);
        Route::post('/apply', [ReferralController::class, 'createReferralCode']);
        Route::get('/',       [ReferralController::class, 'getReferralData']);
    });

    Route::prefix('payouts')->group(function () {
        Route::get('/balance', [PayoutController::class, 'balance']);
        Route::get('/history', [PayoutController::class, 'history']);
        Route::post('/',       [PayoutController::class, 'requestPayout']);
    });

    Route::prefix('courses')->group(function () {
        Route::get('/enrollments',              [CourseEnrollmentController::class, 'getUserEnrollments']);
        Route::get('/{courseId}/enrollment-status', [CourseEnrollmentController::class, 'checkEnrollmentStatus']);
        Route::get('/{courseId}/check-access',  [CourseEnrollmentController::class, 'checkAccess']);

        Route::prefix('{courseId}/resources')->group(function () {
            Route::get('/',            [CourseResourcesController::class, 'getCourseResources']);
            Route::post('/time-spent', [CourseResourcesController::class, 'updateTimeSpent']);
        });
    });

    Route::prefix('courses/{courseId}/upgrade')->group(function () {
        Route::get('/options',   [TrackUpgradeController::class, 'getUpgradeOptions']);
        Route::post('/initiate', [TrackUpgradeController::class, 'initiateUpgrade']);
    });

    Route::post(
        '/enrollments/{enrollmentId}/finalise-upgrade',
        [TrackUpgradeController::class, 'finaliseUpgrade']
    );

    Route::prefix('materials')->group(function () {
        Route::post('/{itemId}/complete',   [CourseResourcesController::class, 'markItemCompleted']);
        Route::post('/{itemId}/incomplete', [CourseResourcesController::class, 'markItemIncomplete']);
        Route::get('/{itemId}/download',    [CourseResourcesController::class, 'downloadMaterial']);
        Route::get('/{itemId}/preview-url', [CourseResourcesController::class, 'getPreviewUrl']);
        Route::get('/{itemId}/preview',     [CourseResourcesController::class, 'previewMaterial']);

        // Sprint tasks — student responses (heavy validation in TaskSubmissionService)
        Route::get('/{itemId}/task', [\App\Http\Controllers\Api\TaskSubmissionController::class, 'show'])->whereNumber('itemId');
        Route::post('/{itemId}/task', [\App\Http\Controllers\Api\TaskSubmissionController::class, 'submit'])
            ->whereNumber('itemId')->middleware('throttle:task-submit');
        Route::get('/task-submissions/{submissionId}/file', [\App\Http\Controllers\Api\TaskSubmissionController::class, 'downloadOwn'])->whereNumber('submissionId');
    });

    Route::prefix('scholarships')->group(function () {
        Route::get('/eligibility/{courseId}', [ScholarshipController::class, 'checkEligibility']);
        Route::post('/apply/{courseId}',      [ScholarshipController::class, 'apply']);
        Route::get('/course/{courseId}',      [ScholarshipController::class, 'getForCourse']);
        Route::get('/my-applications',        [ScholarshipController::class, 'myApplications']);
    });

    // ── Student Projects ───────────────────────────────────────────────────
    Route::prefix('student/projects')->group(function () {
        Route::get('/',                       [StudentProjectController::class, 'index']);
        Route::get('/course/{courseId}',      [StudentProjectController::class, 'forCourse']);
        Route::get('/{projectId}/detail',     [StudentProjectController::class, 'show']);
        Route::post('/{projectId}/submit',    [StudentProjectController::class, 'submit']);
        Route::post('/{projectId}/checkin',   [StudentProjectController::class, 'checkin']);
        Route::get('/{projectId}/submissions',[StudentProjectController::class, 'mySubmissions']);
    });

    // student Profile
    Route::prefix('profile')->group(function () {
        Route::get('/',          [UserProfileController::class, 'show']);
        Route::put('/',          [UserProfileController::class, 'update']);
        Route::post('/avatar',   [UserProfileController::class, 'uploadAvatar']);
        Route::delete('/avatar', [UserProfileController::class, 'deleteAvatar']);
        Route::get('/activity',  [UserProfileController::class, 'activityLog']);
    });

    // student Settings
    Route::prefix('settings')->group(function () {
        Route::get('/',                  [UserSettingsController::class, 'show']);
        Route::put('/notifications',     [UserSettingsController::class, 'updateNotifications']);
        Route::put('/privacy',           [UserSettingsController::class, 'updatePrivacy']);
        Route::put('/password',          [UserSettingsController::class, 'changePassword']);
        Route::delete('/account',        [UserSettingsController::class, 'deleteAccount']);
    });
});

// =================== PUBLIC CMS (read-only; used by getStaticProps) =================== //
Route::middleware(['throttle:cms-read', 'public.cache:0'])->prefix('cms')->group(function () {
    Route::get('/pages/{slug}',  [CmsController::class, 'page']);
    Route::get('/globals',       [CmsController::class, 'globals']);
    Route::get('/custom-pages',  [CmsController::class, 'customPages']);
});

Route::middleware('throttle:api')->prefix('consultations')->group(function () {
    Route::get('/pricing',        [ConsultationController::class, 'getPricing']);
    Route::get('/booked-slots',   [ConsultationController::class, 'bookedSlots']);
    Route::get('/available-slots',[ConsultationController::class, 'availableSlots']);
    Route::get('/schedule',       [ConsultationController::class, 'schedule']);
    Route::get('/free-days',      [ConsultationController::class, 'freeDays']);
    Route::get('/verify',         [ConsultationPaymentController::class, 'verify']);
});

// =================== MARKETING LANDING PAGE =================== //
Route::middleware(['throttle:cms-read', 'public.cache:0'])->get('/landing', [\App\Http\Controllers\Api\LandingPageController::class, 'show']);
// Free webinar registration form (5 per minute per IP).
Route::middleware('throttle:5,1')->post('/landing/webinar-register', [\App\Http\Controllers\Api\LandingWebinarController::class, 'register']);

// =================== LEARNEXITY TV WEBINAR (tv.learnexity.org) =================== //
Route::middleware('throttle:api')->prefix('tv')->group(function () {
    Route::get('/settings', [\App\Http\Controllers\Api\TvWebinarController::class, 'settings']);
    Route::get('/verify',   [\App\Http\Controllers\Api\TvWebinarController::class, 'verify']);
});
Route::middleware('throttle:payments')->prefix('tv')->group(function () {
    Route::post('/register', [\App\Http\Controllers\Api\TvWebinarController::class, 'register']);
    Route::post('/checkout', [\App\Http\Controllers\Api\TvWebinarController::class, 'checkout']);
});

Route::middleware('throttle:payments')->prefix('consultations')->group(function () {
    Route::post('/initiate', [ConsultationPaymentController::class, 'initiate']);
});

// =================== PROTECTED INSTRUCTOR ROUTES (throttle:api) =================== //

Route::middleware(['auth:instructor', 'throttle:api'])->prefix('instructor')->group(function () {

    Route::get('/me',      [InstructorAuthController::class, 'me']);
    Route::post('/logout', [InstructorAuthController::class, 'logout']);

    Route::get('/courses',            [InstructorCourseController::class, 'myCourses']);
    Route::get('/courses/{courseId}', [InstructorCourseController::class, 'getCourse']);

    // Sprint CRUD
    Route::post  ('/courses/{courseId}/sprints',            [InstructorCourseController::class, 'createSprint']);
    Route::put   ('/courses/{courseId}/sprints/{sprintId}', [InstructorCourseController::class, 'updateSprint']);
    Route::delete('/courses/{courseId}/sprints/{sprintId}', [InstructorCourseController::class, 'deleteSprint']);

    // Topic CRUD
    Route::post  ('/courses/{courseId}/sprints/{sprintId}/topics', [InstructorCourseController::class, 'createTopic']);
    Route::put   ('/courses/{courseId}/topics/{itemId}',           [InstructorCourseController::class, 'updateTopic']);
    Route::delete('/courses/{courseId}/topics/{itemId}',           [InstructorCourseController::class, 'deleteTopic']);
    Route::post  ('/courses/{courseId}/topics/{itemId}/upload',    [InstructorCourseController::class, 'uploadTopicFile']);

    // Projects
    Route::get  ('/courses/{courseId}/projects',  [InstructorCourseController::class, 'getProjects']);
    Route::post ('/courses/{courseId}/projects',  [InstructorCourseController::class, 'createProject']);
    Route::patch('/projects/{projectId}/phase',   [InstructorCourseController::class, 'advancePhase']);

    // Submissions
    Route::get ('/projects/{projectId}/submissions',  [InstructorCourseController::class, 'getSubmissions']);
    Route::post('/submissions/{submissionId}/review', [InstructorCourseController::class, 'reviewSubmission']);

    // Sprint tasks — requirements + reviewing submissions (own courses only)
    Route::put ('/courses/{courseId}/topics/{itemId}/task',      [\App\Http\Controllers\Api\TaskReviewController::class, 'instructorSaveConfig'])->whereNumber('itemId');
    Route::post('/courses/{courseId}/sprints/{sprintId}/tasks',  [\App\Http\Controllers\Api\TaskReviewController::class, 'instructorCreateTask'])->whereNumber('sprintId');
    Route::get ('/courses/{courseId}/task-submissions',          [\App\Http\Controllers\Api\TaskReviewController::class, 'instructorList']);
    Route::post('/task-submissions/{submissionId}/grade',        [\App\Http\Controllers\Api\TaskReviewController::class, 'instructorGrade'])->whereNumber('submissionId');
    Route::get ('/task-submissions/{submissionId}/file',         [\App\Http\Controllers\Api\TaskReviewController::class, 'instructorFile'])->whereNumber('submissionId');
});

// =================== PUBLIC COURSE ROUTES (throttle:api) =================== //

Route::middleware(['throttle:api', 'public.cache:30'])->prefix('courses')->group(function () {
    Route::get('/',           [CourseController::class, 'index']);
    Route::get('/featured',   [CourseController::class, 'featured']);
    Route::get('/freemium',   [CourseController::class, 'freemium']);
    Route::get('/free',       [CourseController::class, 'free']);
    Route::get('/search',     [CourseController::class, 'search']);
    Route::get('/by-track',   [CourseController::class, 'byTrack']);
    Route::get('/team-instructors', [\App\Http\Controllers\Api\TeamCoursesController::class, 'index']);
    Route::get('/{courseId}', [CourseController::class, 'show']);
});

// =================== ADMIN ROUTES (protected — throttle:api) =================== //

Route::middleware(['admin.auth'])->get('/debug/auth', function () {
    return response()->json([
        'authenticated' => true,
        'user'          => auth()->user(),
        'token'         => request()->bearerToken() ? 'Token present' : 'No token',
    ]);
});

Route::middleware(['admin.auth', 'throttle:api'])->prefix('admin')->group(function () {

    Route::post('/logout',  [App\Http\Controllers\Api\AdminAuthController::class, 'logout']);
    Route::post('/refresh', [App\Http\Controllers\Api\AdminAuthController::class, 'refresh']);
    Route::get('/me',       [App\Http\Controllers\Api\AdminAuthController::class, 'me']);

    Route::get('/dashboard', [AdminDashboardController::class, 'index']);

    // Team (super-admin-only management of other admin accounts + their permissions)
    // Database backups — super admins only
    Route::middleware('admin.super')->prefix('backups')->group(function () {
        Route::post('/unlock',          [App\Http\Controllers\Api\AdminBackupController::class, 'unlock'])->middleware('throttle:5,10');
        Route::get('/',                 [App\Http\Controllers\Api\AdminBackupController::class, 'index']);
        Route::post('/run',             [App\Http\Controllers\Api\AdminBackupController::class, 'run'])->middleware('throttle:5,10');
        Route::get('/{file}/download',  [App\Http\Controllers\Api\AdminBackupController::class, 'download'])->where('file', '[A-Za-z0-9._-]+');
    });

    Route::middleware('admin.super')->prefix('team')->group(function () {
        Route::get('/',        [App\Http\Controllers\Api\AdminManagementController::class, 'index']);
        Route::post('/',       [App\Http\Controllers\Api\AdminManagementController::class, 'store']);
        Route::put('/{id}',    [App\Http\Controllers\Api\AdminManagementController::class, 'update']);
        Route::delete('/{id}', [App\Http\Controllers\Api\AdminManagementController::class, 'destroy']);
    });

    // Students — fine-grained: viewing, granting access, and emailing are
    // independently gated (an admin might have one without the others).
    Route::prefix('students')->group(function () {
        Route::middleware('admin.permission:students')->group(function () {
            Route::get('/',              [AdminStudentController::class, 'index']);
            Route::get('/statistics',    [AdminStudentController::class, 'getStatistics']);
            Route::get('/filter-options', [AdminStudentController::class, 'filterOptions']);
            Route::get('/{id}',          [AdminStudentController::class, 'show']);
        });
        Route::post('/send-message', [AdminStudentController::class, 'sendMessage'])
            ->middleware('admin.permission:send_emails');
        Route::post('/send-message/preview', [AdminStudentController::class, 'previewMessage'])
            ->middleware(['admin.permission:send_emails', 'throttle:60,1']);
        Route::post('/send-message/test', [AdminStudentController::class, 'sendTestMessage'])
            ->middleware(['admin.permission:send_emails', 'throttle:10,1']);
        Route::post('/enrollments/{enrollmentId}/grant-access', [AdminStudentController::class, 'grantAccess'])
            ->middleware('admin.permission:grant_course_access');
        Route::post('/enrollments/{enrollmentId}/revoke-access', [AdminStudentController::class, 'revokeAccess'])
            ->middleware('admin.permission:grant_course_access');
    });

    // Kids
    Route::prefix('kids')->middleware('admin.permission:kids')->group(function () {
        Route::get('/courses',             [AdminKidsController::class, 'courses']);
        Route::put('/courses/{id}/prices', [AdminKidsController::class, 'updatePrices']);
        Route::get('/enrollments',         [AdminKidsController::class, 'enrollments']);
    });

    // Referrals
    Route::prefix('referrals')->middleware('admin.permission:referrals')->group(function () {
        Route::get('/stats',            [AdminReferralController::class, 'stats']);
        Route::get('/history',          [AdminReferralController::class, 'history']);
        Route::get('/public-referrers', [AdminReferralController::class, 'publicReferrers']);
    });

    // Website CMS — pages, navbar/footer, media, revision history
    Route::prefix('cms')->middleware('admin.permission:cms')->group(function () {
        Route::get('/pages',            [AdminCmsController::class, 'index']);
        Route::post('/pages',           [AdminCmsController::class, 'store']);
        Route::get('/pages/{slug}',     [AdminCmsController::class, 'show']);
        Route::put('/pages/{slug}',     [AdminCmsController::class, 'update']);
        Route::delete('/pages/{slug}',  [AdminCmsController::class, 'destroy']);

        Route::get('/globals/{key}',    [AdminCmsController::class, 'showGlobal']);
        Route::put('/globals/{key}',    [AdminCmsController::class, 'updateGlobal']);
        Route::delete('/globals/{key}', [AdminCmsController::class, 'resetGlobal']);

        Route::get('/revisions',               [AdminCmsController::class, 'revisions']);
        Route::get('/revisions/{id}',          [AdminCmsController::class, 'revision'])->whereNumber('id');
        Route::post('/revisions/{id}/restore', [AdminCmsController::class, 'restore'])->whereNumber('id');

        Route::get('/media',          [AdminCmsMediaController::class, 'index']);
        Route::post('/media',         [AdminCmsMediaController::class, 'store']);
        // Large videos in pieces (own, higher rate limit: one request per piece)
        Route::withoutMiddleware('throttle:api')->middleware('throttle:900,1')->prefix('media/chunked')->group(function () {
            Route::post('/start',            [\App\Http\Controllers\Api\AdminCmsChunkedUploadController::class, 'start']);
            Route::post('/{id}',             [\App\Http\Controllers\Api\AdminCmsChunkedUploadController::class, 'chunk']);
            Route::post('/{id}/finish',      [\App\Http\Controllers\Api\AdminCmsChunkedUploadController::class, 'finish']);
            Route::delete('/{id}',           [\App\Http\Controllers\Api\AdminCmsChunkedUploadController::class, 'cancel']);
        });
        Route::patch('/media/{id}',   [AdminCmsMediaController::class, 'update'])->whereNumber('id');
        Route::delete('/media/{id}',  [AdminCmsMediaController::class, 'destroy'])->whereNumber('id');

        // Email templates (Website CMS → Emails)
        Route::get('/emails',                [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'index']);
        Route::put('/emails/{key}/enabled',  [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'setEnabled']);
        Route::put('/email-switches/pause-all', [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'setAllPaused']);
        Route::get('/emails/{key}',          [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'show']);
        Route::put('/emails/{key}',          [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'update']);
        Route::delete('/emails/{key}',       [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'destroy']);
        Route::post('/emails/{key}/preview', [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'preview']);
        Route::post('/emails/{key}/test',    [\App\Http\Controllers\Api\AdminEmailTemplateController::class, 'test'])->middleware('throttle:10,1');
    });

    // Refer & Earn payouts (same 'referrals' permission — same admin screen)
    Route::prefix('payouts')->middleware('admin.permission:referrals')->group(function () {
        Route::get('/',              [AdminPayoutController::class, 'index']);
        Route::get('/stats',         [AdminPayoutController::class, 'stats']);
        Route::post('/{id}/approve', [AdminPayoutController::class, 'approve']);
        Route::post('/{id}/decline', [AdminPayoutController::class, 'decline']);
    });

    // Scholarships
    Route::prefix('scholarships')->middleware('admin.permission:scholarships')->group(function () {
        Route::get('/',              [AdminScholarshipController::class, 'index']);
        Route::get('/stats',         [AdminScholarshipController::class, 'stats']);
        Route::patch('/{id}/review', [AdminScholarshipController::class, 'review']);
        Route::patch('/{id}/reject', [AdminScholarshipController::class, 'reject']);
        Route::patch('/{id}/revoke', [AdminScholarshipController::class, 'revoke']);
    });

    // Registration fee (single platform-wide setting, applies across all courses)
    Route::prefix('registration-fee')->middleware('admin.permission:registration_fee')->group(function () {
        Route::get('/settings', [AdminRegistrationFeeController::class, 'getSettings']);
        Route::put('/settings', [AdminRegistrationFeeController::class, 'updateSettings']);
    });

    // Scholarship countdown (single platform-wide deadline, homepage banner)
    Route::prefix('scholarship-countdown')->middleware('admin.permission:scholarship_countdown')->group(function () {
        Route::get('/settings', [App\Http\Controllers\Api\AdminScholarshipSettingController::class, 'getSettings']);
        Route::put('/settings', [App\Http\Controllers\Api\AdminScholarshipSettingController::class, 'updateSettings']);
    });

    // Certificate/Badge generators — reusable admin-managed template pairings
    Route::prefix('certificate-badge-generators')->middleware('admin.permission:certificate_badge_generators')->group(function () {
        Route::get('/',                       [AdminCertificateBadgeGeneratorController::class, 'index']);
        Route::post('/',                      [AdminCertificateBadgeGeneratorController::class, 'store']);
        Route::get('/{id}',                   [AdminCertificateBadgeGeneratorController::class, 'show']);
        // POST (not PUT) — this accepts multipart/form-data file uploads,
        // which PHP doesn't populate $_FILES for on a real PUT request.
        Route::post('/{id}',                  [AdminCertificateBadgeGeneratorController::class, 'update']);
        Route::delete('/{id}',                [AdminCertificateBadgeGeneratorController::class, 'destroy']);
        Route::post('/{id}/preview-badge',       [AdminCertificateBadgeGeneratorController::class, 'previewBadge']);
        Route::post('/{id}/preview-certificate', [AdminCertificateBadgeGeneratorController::class, 'previewCertificate']);
    });

    // Certificate signer (global director name + signature)
    Route::prefix('certificate-signer')->middleware('admin.permission:certificate_signer')->group(function () {
        Route::get('/', [App\Http\Controllers\Api\AdminCertificateSignerController::class, 'getSettings']);
        Route::post('/', [App\Http\Controllers\Api\AdminCertificateSignerController::class, 'updateSettings']);
    });

    // Course-completion certificate design (single platform-wide template)
    Route::prefix('course-certificate-template')->middleware('admin.permission:course_certificate_template')->group(function () {
        Route::get('/', [App\Http\Controllers\Api\AdminCourseCertificateTemplateController::class, 'getSettings']);
        Route::post('/', [App\Http\Controllers\Api\AdminCourseCertificateTemplateController::class, 'updateSettings']);
        Route::post('/preview', [App\Http\Controllers\Api\AdminCourseCertificateTemplateController::class, 'previewCertificate']);
    });

    // Sprint/course-completion badge design (single platform-wide template)
    Route::prefix('course-badge-template')->middleware('admin.permission:course_badge_template')->group(function () {
        Route::get('/', [App\Http\Controllers\Api\AdminCourseBadgeTemplateController::class, 'getSettings']);
        Route::post('/', [App\Http\Controllers\Api\AdminCourseBadgeTemplateController::class, 'updateSettings']);
        Route::post('/preview', [App\Http\Controllers\Api\AdminCourseBadgeTemplateController::class, 'previewBadge']);
    });

    // "I will be attending" flyer — standalone singleton settings, one-off feature
    // Marketing landing page
    Route::prefix('landing')->middleware('admin.permission:landing')->group(function () {
        Route::get('/',       [\App\Http\Controllers\Api\AdminLandingController::class, 'show']);
        Route::get('/registrations',        [\App\Http\Controllers\Api\LandingWebinarController::class, 'index']);
        Route::get('/registrations/export', [\App\Http\Controllers\Api\LandingWebinarController::class, 'export']);
        Route::delete('/registrations/{id}', [\App\Http\Controllers\Api\LandingWebinarController::class, 'destroy'])->whereNumber('id');
        Route::put('/',       [\App\Http\Controllers\Api\AdminLandingController::class, 'update']);
        Route::post('/image', [\App\Http\Controllers\Api\AdminLandingController::class, 'uploadImage']);
        Route::post('/reset', [\App\Http\Controllers\Api\AdminLandingController::class, 'reset']);
    });

    // Learnexity TV webinar — settings + registrations
    Route::prefix('tv')->middleware('admin.permission:tv')->group(function () {
        Route::get('/settings',                     [\App\Http\Controllers\Api\AdminTvController::class, 'getSettings']);
        Route::put('/settings',                     [\App\Http\Controllers\Api\AdminTvController::class, 'updateSettings']);
        Route::get('/registrations',                [\App\Http\Controllers\Api\AdminTvController::class, 'index']);
        Route::get('/registrations/export',         [\App\Http\Controllers\Api\AdminTvController::class, 'export']);
        Route::put('/registrations/{id}',           [\App\Http\Controllers\Api\AdminTvController::class, 'update'])->whereNumber('id');
        Route::delete('/registrations/{id}',        [\App\Http\Controllers\Api\AdminTvController::class, 'destroy'])->whereNumber('id');
        Route::post('/send-join-link',              [\App\Http\Controllers\Api\AdminTvController::class, 'sendJoinLink']);
        Route::post('/send-recording',              [\App\Http\Controllers\Api\AdminTvController::class, 'sendRecording']);
    });

    Route::prefix('attending-flyer')->middleware('admin.permission:attending_flyer')->group(function () {
        Route::get('/settings',  [AdminAttendingFlyerController::class, 'getSettings']);
        Route::post('/settings', [AdminAttendingFlyerController::class, 'updateSettings']);
        Route::post('/preview',  [AdminAttendingFlyerController::class, 'previewFlyer']);
    });

    // Instructors
    Route::prefix('instructors')->middleware('admin.permission:instructors')->group(function () {
        Route::get('/',                     [AdminInstructorController::class, 'index']);
        Route::post('/',                    [AdminInstructorController::class, 'store']);
        Route::get('/{id}',                 [AdminInstructorController::class, 'show']);
        Route::put('/{id}',                 [AdminInstructorController::class, 'update']);
        Route::delete('/{id}',              [AdminInstructorController::class, 'destroy']);
        Route::post('/{id}/reset-password', [AdminInstructorController::class, 'resetPassword']);
    });

    // consultation

    Route::prefix('consultations')->middleware('admin.permission:consultations')->group(function () {
        Route::get('/settings',           [AdminConsultationController::class, 'getSettings']);
        Route::put('/settings',           [AdminConsultationController::class, 'updateSettings']);
        Route::get('/free-days',          [AdminConsultationController::class, 'getFreeDays']);
        Route::post('/free-days',         [AdminConsultationController::class, 'addFreeDay']);
        Route::delete('/free-days/{id}',  [AdminConsultationController::class, 'removeFreeDay']);
        Route::get('/availability',          [AdminConsultationController::class, 'getAvailability']);
        Route::post('/availability',         [AdminConsultationController::class, 'addAvailability']);
        Route::patch('/availability/{id}',   [AdminConsultationController::class, 'updateAvailability']);
        Route::delete('/availability/{id}',  [AdminConsultationController::class, 'removeAvailability']);
        Route::get('/stats',     [AdminConsultationController::class, 'stats']);
        Route::get('/',          [AdminConsultationController::class, 'index']);
        Route::get('/{id}',      [AdminConsultationController::class, 'show']);
        Route::patch('/{id}',    [AdminConsultationController::class, 'update']);
        Route::delete('/{id}',  [AdminConsultationController::class, 'destroy']);
    });

    // Course groups (admin-only organization — e.g. "Data Analysis" holding
    // several related courses). A group can hold many courses; a course can
    // also stand alone with no group.
    Route::prefix('course-groups')->middleware('admin.permission:course_groups')->group(function () {
        Route::get('/',                          [AdminCourseGroupController::class, 'index']);
        Route::post('/',                         [AdminCourseGroupController::class, 'store']);
        Route::put('/{id}',                      [AdminCourseGroupController::class, 'update']);
        Route::delete('/{id}',                   [AdminCourseGroupController::class, 'destroy']);
        Route::post('/{id}/courses',             [AdminCourseGroupController::class, 'assignCourses']);
        Route::delete('/{id}/courses/{courseId}', [AdminCourseGroupController::class, 'removeCourse']);
    });

    // Courses
    Route::prefix('courses')->middleware('admin.permission:courses')->group(function () {
        // Sprint tasks — requirements + reviewing submissions
        Route::post('/task-submissions/{submissionId}/grade', [\App\Http\Controllers\Api\TaskReviewController::class, 'adminGrade'])->whereNumber('submissionId');
        Route::get('/task-submissions/{submissionId}/file',   [\App\Http\Controllers\Api\TaskReviewController::class, 'adminFile'])->whereNumber('submissionId');
        Route::put('/{courseId}/resources/items/{itemId}/task', [\App\Http\Controllers\Api\TaskReviewController::class, 'adminSaveConfig'])->whereNumber('itemId');
        Route::get('/{courseId}/task-submissions',            [\App\Http\Controllers\Api\TaskReviewController::class, 'adminList']);

        Route::get('/',              [AdminCourseController::class, 'index']);
        Route::get('/statistics',    [AdminCourseController::class, 'getStatistics']);
        Route::post('/',             [AdminCourseController::class, 'store']);
        Route::get('/{courseId}',    [AdminCourseController::class, 'show']);
        Route::put('/{courseId}',    [AdminCourseController::class, 'update']);
        Route::post('/{courseId}/update',   [AdminCourseController::class, 'update']);
        Route::delete('/{courseId}', [AdminCourseController::class, 'destroy']);
        Route::put('/{courseId}/pricing',   [AdminCourseController::class, 'updatePricingAndSettings']);
        Route::patch('/{courseId}/toggle-status', [AdminCourseController::class, 'toggleStatus']);

        Route::get ('/{courseId}/details',                   [AdminCourseController::class, 'getDetails']);
        Route::post('/{courseId}/details/tools/sync',        [AdminCourseController::class, 'syncTools']);
        Route::post('/{courseId}/details/learnings/sync',    [AdminCourseController::class, 'syncLearnings']);
        Route::post('/{courseId}/details/benefits/sync',     [AdminCourseController::class, 'syncBenefits']);
        Route::post('/{courseId}/details/career-paths/sync', [AdminCourseController::class, 'syncCareerPaths']);
        Route::post('/{courseId}/details/industries/sync',   [AdminCourseController::class, 'syncIndustries']);
        Route::post('/{courseId}/details/salary',            [AdminCourseController::class, 'upsertSalary']);
        Route::post('/{courseId}/instructors',               [\App\Http\Controllers\Api\AdminCourseExtrasController::class, 'syncInstructors']);
        Route::put('/{courseId}/compare-prices',             [\App\Http\Controllers\Api\AdminCourseExtrasController::class, 'updateComparePrices']);
        Route::put('/{courseId}/layout',                     [\App\Http\Controllers\Api\AdminCourseExtrasController::class, 'updateLayout']);
        Route::put('/{courseId}/page-copy',                  [\App\Http\Controllers\Api\AdminCourseExtrasController::class, 'updatePageCopy']);
        Route::post('/layout/apply-all',                     [\App\Http\Controllers\Api\AdminCourseExtrasController::class, 'applyLayoutToAll']);

        Route::prefix('{courseId}/details')->group(function () {
            Route::post('/tools',         [AdminCourseDetailsController::class, 'addTool']);
            Route::post('/learnings',     [AdminCourseDetailsController::class, 'addLearning']);
            Route::post('/benefits',      [AdminCourseDetailsController::class, 'addBenefit']);
            Route::post('/career-paths',  [AdminCourseDetailsController::class, 'addCareerPath']);
            Route::post('/industries',    [AdminCourseDetailsController::class, 'addIndustry']);
            Route::post('/salary',        [AdminCourseDetailsController::class, 'addSalary']);
            Route::get('/',               [AdminCourseDetailsController::class, 'getCourseDetails']);
            Route::delete('/tools/{toolId}',              [AdminCourseDetailsController::class, 'deleteTool']);
            Route::delete('/learnings/{learningId}',      [AdminCourseDetailsController::class, 'deleteLearning']);
            Route::delete('/benefits/{benefitId}',        [AdminCourseDetailsController::class, 'deleteBenefit']);
            Route::delete('/career-paths/{careerPathId}', [AdminCourseDetailsController::class, 'deleteCareerPath']);
            Route::delete('/industries/{industryId}',     [AdminCourseDetailsController::class, 'deleteIndustry']);
        });

        Route::prefix('{courseId}/resources')->group(function () {
            Route::post('/materials',                        [AdminCourseResourcesController::class, 'createMaterial']);
            Route::post('/reorder',                          [AdminCourseResourcesController::class, 'reorder']);
            Route::put('/materials/{materialId}',            [AdminCourseResourcesController::class, 'updateMaterial']);
            Route::delete('/materials/{materialId}',         [AdminCourseResourcesController::class, 'deleteMaterial']);
            Route::post('/materials/{materialId}/items',     [AdminCourseResourcesController::class, 'addMaterialItem']);
            Route::put('/items/{itemId}',                    [AdminCourseResourcesController::class, 'updateMaterialItem']);
            Route::delete('/items/{itemId}',                 [AdminCourseResourcesController::class, 'deleteMaterialItem']);
            Route::post('/items/{itemId}/upload',            [AdminCourseResourcesController::class, 'uploadMaterialFile']);
            Route::post('/external-resources/reorder',       [AdminCourseResourcesController::class, 'reorderExternalResources']);
            Route::post('/external-resources',               [AdminCourseResourcesController::class, 'createExternalResource']);
            Route::put('/external-resources/{resourceId}',  [AdminCourseResourcesController::class, 'updateExternalResource']);
            Route::delete('/external-resources/{resourceId}',[AdminCourseResourcesController::class, 'deleteExternalResource']);
            Route::post('/badges',                           [AdminCourseResourcesController::class, 'createBadge']);
            Route::put('/badges/{badgeId}',                  [AdminCourseResourcesController::class, 'updateBadge']);
            Route::delete('/badges/{badgeId}',               [AdminCourseResourcesController::class, 'deleteBadge']);
            Route::post('/cohort',                           [AdminCourseResourcesController::class, 'createCohort']);
            Route::put('/cohort/{cohortId}',                 [AdminCourseResourcesController::class, 'updateCohort']);
            Route::post('/cohort/{cohortId}/participants',       [AdminCourseResourcesController::class, 'addParticipant']);
            Route::put('/cohort/participants/{participantId}',   [AdminCourseResourcesController::class, 'updateParticipant']);
            Route::delete('/cohort/participants/{participantId}',[AdminCourseResourcesController::class, 'removeParticipant']);
        });
    });

    // Badges (global admin view — create/edit/delete + manual award)
    Route::prefix('badges')->middleware('admin.permission:badges')->group(function () {
        Route::get('/',                      [AdminBadgeController::class, 'index']);
        Route::post('/',                     [AdminBadgeController::class, 'store']);
        Route::get('/users/search',          [AdminBadgeController::class, 'searchUsers']);
        Route::put('/{badgeId}',             [AdminBadgeController::class, 'update']);
        Route::delete('/{badgeId}',          [AdminBadgeController::class, 'destroy']);
        Route::get('/{badgeId}/holders',     [AdminBadgeController::class, 'holders']);
        Route::post('/{badgeId}/award',      [AdminBadgeController::class, 'award']);
        Route::delete('/{badgeId}/award/{userId}', [AdminBadgeController::class, 'revokeAward']);
        Route::get('/unlocked/{userBadgeId}/download', [AdminBadgeController::class, 'downloadArtifact']);
    });

    // Certificates
    Route::prefix('certificates')->middleware('admin.permission:certificates')->group(function () {
        Route::get('/',                  [AdminCertificateController::class, 'index']);
        Route::get('/statistics',        [AdminCertificateController::class, 'statistics']);
        Route::post('/issue',            [AdminCertificateController::class, 'issue']);
        Route::post('/{id}/revoke',      [AdminCertificateController::class, 'revoke']);
        Route::post('/{id}/reinstate',   [AdminCertificateController::class, 'reinstate']);
        Route::post('/{id}/regenerate',  [AdminCertificateController::class, 'regeneratePdf']);
        Route::get('/{id}/download',     [AdminCertificateController::class, 'download']);
    });

    // Activity log / analytics (see AdminActivityLogController)
    Route::prefix('activity')->middleware('admin.permission:activity')->group(function () {
        Route::get('/',        [AdminActivityLogController::class, 'index']);
        Route::get('/summary', [AdminActivityLogController::class, 'summary']);
    });
});

// =================== KIDS ROUTES (throttle:api for enrollment, throttle:payments for payment init) =================== //

use App\Http\Controllers\Api\KidsController;


Route::middleware('throttle:api')->prefix('kids')->group(function () {
    Route::get('/courses',                 [KidsController::class, 'courses']);
    Route::get('/enrollment/lookup',       [KidsController::class, 'lookupByEmail']);
    Route::get('/enrollment/{id}',         [KidsController::class, 'getEnrollment']);
    Route::get('/resume/{token}',          [KidsController::class, 'resumeByToken']);
    Route::post('/enrollment/{id}/verify', [KidsController::class, 'verifyPayment']);
    Route::get('/stripe/verify',           [KidsStripeController::class, 'verify']);
    Route::get('/paystack/verify',         [KidsPaystackController::class, 'verify']);
});

Route::middleware('throttle:payments')->prefix('kids')->group(function () {
    Route::post('/enroll',              [KidsController::class, 'enroll']);
    Route::post('/stripe/checkout',     [KidsStripeController::class, 'createCheckout']);
    Route::post('/paystack/initialize', [KidsPaystackController::class, 'initialize']);
});

// =================== PUBLIC REFERRAL ROUTES (throttle:auth — same as login) =================== //

use App\Http\Controllers\Api\PublicReferralController;

Route::middleware('throttle:auth')->prefix('referrals/public')->group(function () {
    Route::post('/register', [PublicReferralController::class, 'register']);
    Route::post('/login',    [PublicReferralController::class, 'login']);
});

Route::middleware(['jwt.auth.re', 'throttle:api'])->group(function () {
    Route::get('/referrals/public/stats', [PublicReferralController::class, 'stats']);

    Route::prefix('payouts/public')->group(function () {
        Route::get('/balance', [PayoutController::class, 'balance']);
        Route::get('/history', [PayoutController::class, 'history']);
        Route::post('/',       [PayoutController::class, 'requestPayout']);
    });
});