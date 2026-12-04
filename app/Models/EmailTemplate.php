<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EmailTemplate extends Model
{
    use BelongsToOrganization;

    public const CATEGORIES = [
        'general',
        'outreach',
        'follow_up',
        'proposal',
        'onboarding',
        'renewal',
    ];

    protected $fillable = [
        'org_id',
        'name',
        'subject',
        'body',
        'category',
        'created_by',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Render merge fields ({{contact.name}}, {{company.name}}, {{deal.title}}, {{user.name}})
     * for the given contact, sender, and optional deal.
     *
     * @return array{subject: string, body: string}
     */
    public static function renderMergeFields(
        string $subject,
        string $body,
        Contact $contact,
        User $user,
        ?Deal $deal = null,
    ): array {
        $replacements = [
            'contact.name' => $contact->name ?? '',
            'company.name' => $contact->company?->name ?? '',
            'deal.title' => $deal?->title ?? '',
            'user.name' => $user->name ?? '',
        ];

        $replace = static function (string $text) use ($replacements): string {
            return (string) preg_replace_callback(
                '/\{\{\s*(contact\.name|company\.name|deal\.title|user\.name)\s*\}\}/i',
                static fn (array $matches) => $replacements[strtolower($matches[1])] ?? '',
                $text
            );
        };

        return [
            'subject' => $replace($subject),
            'body' => $replace($body),
        ];
    }
}
