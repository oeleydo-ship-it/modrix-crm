<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PasswordChangedNotification extends Notification
{
    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your password was changed')
            ->line('The password for your '.config('app.name').' account was just changed, and other devices were signed out.')
            ->line('If this was you, there is nothing else to do.')
            ->line('If it was not you, reset your password now.')
            ->action('Reset password', rtrim((string) config('app.url'), '/').'/forgot-password');
    }
}
