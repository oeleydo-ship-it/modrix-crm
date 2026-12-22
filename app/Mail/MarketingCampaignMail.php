<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class MarketingCampaignMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $emailSubject,
        public readonly string $emailBody,
        public readonly string $organizationName,
        public readonly ?string $previewText = null,
        public readonly ?string $fromName = null,
        public readonly ?string $replyToEmail = null,
        public readonly ?string $trackingPixelUrl = null,
        public readonly ?string $unsubscribeUrl = null,
    ) {}

    public function envelope(): Envelope
    {
        $fromAddress = (string) config('mail.from.address', 'hello@modrixcrm.io');
        $fromName = $this->fromName ?: (string) config('mail.from.name', $this->organizationName);

        return new Envelope(
            from: new Address($fromAddress, $fromName),
            subject: $this->emailSubject,
            replyTo: $this->replyToEmail ? [new Address($this->replyToEmail)] : [],
        );
    }

    public function content(): Content
    {
        $escapedOrg = e($this->organizationName);
        $formattedBody = nl2br(e($this->emailBody));
        $previewHtml = $this->previewText
            ? '<div style="display:none;max-height:0;overflow:hidden;">'.e($this->previewText).'</div>'
            : '';
        $pixelHtml = $this->trackingPixelUrl
            ? '<img src="'.e($this->trackingPixelUrl).'" width="1" height="1" alt="" style="display:none;" />'
            : '';
        $unsubHtml = $this->unsubscribeUrl
            ? '<p style="margin:16px 0 0;font-size:12px;color:#6b7280;">Sent by '.$escapedOrg.'. <a href="'.e($this->unsubscribeUrl).'" style="color:#008060;text-decoration:underline;">Unsubscribe from marketing emails</a></p>'
            : '';

        $html = <<<HTML
<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1f2937;">
  {$previewHtml}
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
    <div style="padding:18px 24px;border-bottom:1px solid #e5e7eb;background:#fafafa;font-weight:600;font-size:15px;color:#111827;">
      {$escapedOrg}
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.65;color:#374151;">
      {$formattedBody}
    </div>
    <div style="padding:16px 24px;border-top:1px solid #e5e7eb;background:#fafafa;">
      {$unsubHtml}
    </div>
  </div>
  {$pixelHtml}
</body>
</html>
HTML;

        return new Content(
            htmlString: $html,
            text: 'emails.plain',
            with: ['plainText' => $this->emailBody.($this->unsubscribeUrl ? "\n\nUnsubscribe: {$this->unsubscribeUrl}" : '')],
        );
    }
}
