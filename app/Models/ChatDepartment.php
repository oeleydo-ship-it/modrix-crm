<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ChatDepartment extends Model
{
    use BelongsToOrganization, SoftDeletes;

    protected $fillable = [
        'org_id',
        'name',
        'slug',
        'description',
        'routing_mode',
        'allow_offline_assignment',
        'is_default',
        'is_active',
        'business_hours',
    ];

    protected function casts(): array
    {
        return [
            'allow_offline_assignment' => 'boolean',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'business_hours' => 'array',
        ];
    }

    public function agents(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'chat_agent_departments', 'department_id', 'user_id')
            ->withPivot(['org_id', 'role'])
            ->withTimestamps();
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(ChatConversation::class, 'department_id');
    }

    public function websites(): HasMany
    {
        return $this->hasMany(ChatWebsite::class, 'default_department_id');
    }
}
