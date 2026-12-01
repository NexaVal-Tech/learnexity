<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Test email used by `php artisan learnexity:mail-doctor`. */
class MailDoctorTestMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $queueName) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Learnexity test — via the "' . $this->queueName . '" queue');
    }

    public function content(): Content
    {
        return new Content(htmlString: '<p>Learnexity mail test — this one went through the <strong>' . e($this->queueName) . '</strong> queue and a queue worker. If you can read this, that route works.</p>');
    }
}
