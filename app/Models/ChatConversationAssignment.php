<?php

namespace App\Models;

use App\Models\Concerns\BelongsToOrganization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatConversationAssignment extends Model
{
    use BelongsToOrganization;

    protected $fillable = [
        'org_id',
        'conversation_id',
        'from_agent_id',
        'to_agent_id',
        'from_department_id',
        'to_department_id',
        'assigned_by_user_id',
        'assignment_type',
        'note',
    ];

    public function fromAgent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'from_agent_id');
    }

    public function toAgent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'to_agent_id');
    }

    public function toDepartment(): BelongsTo
    {
        return $this->belongsTo(ChatDepartment::class, 'to_department_id');
    }
}
