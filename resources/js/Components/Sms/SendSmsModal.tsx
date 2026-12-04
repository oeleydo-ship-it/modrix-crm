import React, { useEffect } from 'react';
import { useForm } from '@inertiajs/react';
import { MessageSquare, Phone, Send } from 'lucide-react';
import Modal from '@/Components/Modal';

interface SendSmsModalProps {
    open: boolean;
    onClose: () => void;
    contactId: number;
    recipientName: string;
    defaultPhone?: string | null;
}

export default function SendSmsModal({
    open,
    onClose,
    contactId,
    recipientName,
    defaultPhone,
}: SendSmsModalProps) {
    const { data, setData, post, processing, errors, reset } = useForm({
        contact_id: contactId,
        to_phone: defaultPhone ?? '',
        message: '',
    });

    useEffect(() => {
        if (open) {
            setData({
                contact_id: contactId,
                to_phone: defaultPhone ?? '',
                message: '',
            });
        }
    }, [open, contactId, defaultPhone]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/sms-marketing/quick-send', {
            preserveScroll: true,
            onSuccess: () => {
                reset('message');
                onClose();
            },
        });
    };

    const segments = Math.max(1, Math.ceil((data.message.length || 1) / 160));

    return (
        <Modal
            open={open}
            onClose={onClose}
            maxWidth="md"
            title={`Send SMS to ${recipientName}`}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[var(--crm-text)]">
                        Phone Number *
                    </label>
                    <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--crm-text-muted)]" />
                        <input
                            type="text"
                            required
                            value={data.to_phone}
                            onChange={(e) => setData('to_phone', e.target.value)}
                            placeholder="+14155550123"
                            className="h-9 w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] pl-9 pr-3 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                        />
                    </div>
                    {errors.to_phone && (
                        <p className="mt-1 text-[11.5px] text-rose-600">{errors.to_phone}</p>
                    )}
                </div>

                <div>
                    <div className="mb-1 flex items-center justify-between">
                        <label className="block text-[12px] font-semibold text-[var(--crm-text)]">
                            SMS Message *
                        </label>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)]">
                            <MessageSquare className="h-3 w-3" />
                            {data.message.length} chars · {segments} segment(s)
                        </span>
                    </div>
                    <textarea
                        rows={4}
                        required
                        maxLength={1600}
                        value={data.message}
                        onChange={(e) => setData('message', e.target.value)}
                        placeholder={`Hi ${recipientName}, following up from our team...`}
                        className="w-full rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-3 text-[13px] text-[var(--crm-text)] focus:border-[var(--crm-accent)] focus:outline-none"
                    />
                    {errors.message && (
                        <p className="mt-1 text-[11.5px] text-rose-600">{errors.message}</p>
                    )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-[var(--crm-border)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)]"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                        <Send className="h-3.5 w-3.5" />
                        {processing ? 'Sending...' : 'Send SMS'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
