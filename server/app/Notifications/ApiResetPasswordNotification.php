<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword as BaseResetPassword;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;

/**
 * Password reset email. Queued on the "emails" queue (same route as the
 * admin emails) so a slow mail server can never time the request out.
 */
class ApiResetPasswordNotification extends BaseResetPassword implements ShouldQueue
{
    use Queueable;

    public string $resetUrl;

    public function __construct(string $token, string $resetUrl)
    {
        parent::__construct($token);
        $this->resetUrl = $resetUrl;
        $this->onQueue('emails');
    }

    protected function resetUrl($notifiable)
    {
        return $this->resetUrl;
    }
}
