<?php

namespace Tests\Feature;

use App\Mail\ContactTemplateMail;
use App\Mail\MarketingCampaignMail;
use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * Sends through the array mailer rather than Mail::fake(), which never builds
 * the message and so cannot notice one that fails to render.
 */
class MailDeliveryTest extends TestCase
{
    use RefreshDatabase;

    /** @return list<Email> */
    private function sent(): array
    {
        return Mail::mailer('array')->getSymfonyTransport()->messages()
            ->map(fn ($message) => $message->getOriginalMessage())->all();
    }

    private function deliver(Mailable $mail): Email
    {
        Mail::mailer('array')->to('client@example.com')->send($mail);

        return $this->sent()[0];
    }

    public function test_contact_email_has_html_and_plain_text(): void
    {
        $email = $this->deliver(new ContactTemplateMail('Hello', "Tom & Ann\n<b>Hi</b>", 'rep@example.com', 'Rep'));

        $this->assertSame('Hello', $email->getSubject());
        $this->assertStringContainsString('Tom &amp; Ann<br />', $email->getHtmlBody());
        $this->assertStringNotContainsString('<b>', $email->getHtmlBody());
        $this->assertSame("Tom & Ann\n<b>Hi</b>", trim($email->getTextBody()));
        $this->assertSame('rep@example.com', $email->getReplyTo()[0]->getAddress());
    }

    public function test_campaign_email_has_unsubscribe_link_in_both_parts(): void
    {
        $email = $this->deliver(new MarketingCampaignMail(
            emailSubject: 'News',
            emailBody: 'Big news',
            organizationName: 'Acme',
            unsubscribeUrl: 'https://crm.test/unsubscribe/abc',
        ));

        $this->assertStringContainsString('https://crm.test/unsubscribe/abc', $email->getHtmlBody());
        $this->assertStringContainsString("Big news\n\nUnsubscribe: https://crm.test/unsubscribe/abc", $email->getTextBody());
    }

    public function test_recording_a_payment_emails_the_receipt(): void
    {
        $this->seed();
        $org = Organization::where('slug', 'acme-corp')->firstOrFail();
        $contact = Contact::withoutGlobalScopes()->where('org_id', $org->id)->whereNotNull('email')->firstOrFail();
        $invoice = Invoice::withoutGlobalScopes()->where('org_id', $org->id)
            ->whereNotIn('status', ['paid', 'void', 'cancelled', 'draft'])->firstOrFail();
        $invoice->forceFill(['contact_id' => $contact->id])->save();
        TenantContext::clear();

        $this->actingAs(User::where('email', 'alex@modrixcrm.io')->firstOrFail())
            ->withSession(['current_org_id' => $org->id])
            ->post("/invoices/{$invoice->id}/payments", ['amount' => 1, 'method' => 'cash'])
            ->assertSessionHasNoErrors();

        $this->assertCount(1, $this->sent());
        $this->assertStringContainsString('Payment Receipt', $this->sent()[0]->getSubject());
        $this->assertSame($contact->email, $this->sent()[0]->getTo()[0]->getAddress());
    }
}
