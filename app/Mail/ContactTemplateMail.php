<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ContactTemplateMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $emailSubject,
        public readonly string $emailBody,
        public readonly ?string $replyToEmail = null,
        public readonly ?string $replyToName = null,
    ) {}

    public function envelope(): Envelope
    {
        $replyTo = $this->replyToEmail
            ? [new Address($this->replyToEmail, $this->replyToName ?? '')]
            : [];

        return new Envelope(
            subject: $this->emailSubject,
            replyTo: $replyTo,
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: nl2br(e($this->emailBody)),
            text: 'emails.plain',
            with: ['plainText' => $this->emailBody],
        );
    }
}
