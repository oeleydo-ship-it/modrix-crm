import type { DocumentTemplateStyle } from '@/types/setup';

type ThumbStyle = 'modern_a4' | 'classic_a4' | 'minimal_a4' | 'executive_a4';

interface Props {
    style: ThumbStyle | DocumentTemplateStyle;
    kind: 'invoice' | 'quote';
}

/*
 * A monochrome miniature of the real A4 layout rendered by DocumentA4Sheet.
 * It mirrors each template's structure (header treatment, table head, rules)
 * in greys only, so templates are compared by layout rather than colour.
 */
const INK = '#1F2937';
const LINE = '#D1D5DB';
const TEXT = '#E5E7EB';
const TEXT_DARK = '#9CA3AF';

function Bar({ w, dark = false, h = 2 }: { w: string; dark?: boolean; h?: number }) {
    return (
        <div
            className="rounded-[1px]"
            style={{ width: w, height: h, backgroundColor: dark ? TEXT_DARK : TEXT }}
        />
    );
}

export function DocumentTemplateThumbnail({ style, kind }: Props) {
    const isClassic = style === 'classic_a4';
    const isMinimal = style === 'minimal_a4';
    const isExecutive = style === 'executive_a4';
    const isModern = !isClassic && !isMinimal && !isExecutive;
    const label = kind === 'invoice' ? 'INVOICE' : 'QUOTATION';

    return (
        <div
            aria-hidden
            className={`mx-auto flex aspect-[210/297] w-full max-w-[118px] flex-col overflow-hidden rounded-[3px] border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${
                isClassic ? 'font-serif' : 'font-sans'
            }`}
        >
            {/* Top strip: modern and classic only */}
            {(isModern || isClassic) && <div className="h-[3px] w-full" style={{ backgroundColor: INK }} />}

            {/* Header */}
            <div
                className="flex items-start justify-between px-[7px] pb-[5px] pt-[6px]"
                style={{
                    backgroundColor: isExecutive ? INK : undefined,
                    borderBottom: isExecutive
                        ? undefined
                        : isClassic
                          ? `1.5px solid ${INK}`
                          : `0.5px solid ${LINE}`,
                }}
            >
                <div className="space-y-[3px] pt-[1px]">
                    <div
                        className="rounded-[1px]"
                        style={{ width: 22, height: 3, backgroundColor: isExecutive ? '#FFFFFF' : INK }}
                    />
                    <div
                        className="rounded-[1px]"
                        style={{ width: 30, height: 1.5, backgroundColor: isExecutive ? '#6B7280' : TEXT }}
                    />
                </div>
                <div className="text-right leading-none">
                    <div
                        className={`text-[6px] ${
                            isMinimal ? 'font-medium tracking-[0.18em]' : 'font-extrabold tracking-wider'
                        } ${isClassic ? 'italic' : ''}`}
                        style={{ color: isExecutive ? '#FFFFFF' : INK }}
                    >
                        {label}
                    </div>
                    <div
                        className="ml-auto mt-[3px] rounded-[1px]"
                        style={{ width: 14, height: 1.5, backgroundColor: isExecutive ? '#6B7280' : TEXT_DARK }}
                    />
                </div>
            </div>

            <div className="flex flex-1 flex-col gap-[6px] px-[7px] pt-[6px]">
                {/* Bill-to / details */}
                <div className="flex justify-between">
                    <div className="space-y-[2px]">
                        <Bar w="12px" dark h={1.5} />
                        <Bar w="26px" />
                        <Bar w="20px" />
                    </div>
                    <div className="space-y-[2px]">
                        <Bar w="18px" />
                        <Bar w="18px" />
                    </div>
                </div>

                {/* Line items table */}
                <div>
                    <div
                        className="h-[5px] w-full"
                        style={
                            isClassic
                                ? {
                                      borderTop: `1.5px solid ${INK}`,
                                      borderBottom: `1.5px solid ${INK}`,
                                      backgroundColor: '#F9FAFB',
                                  }
                                : isMinimal
                                  ? { borderBottom: `0.5px solid ${TEXT_DARK}` }
                                  : { backgroundColor: INK }
                        }
                    />
                    {[0, 1, 2].map((i) => (
                        <div
                            key={i}
                            className="flex items-center justify-between py-[2.5px]"
                            style={{ borderBottom: `0.5px solid ${isMinimal ? '#F3F4F6' : TEXT}` }}
                        >
                            <Bar w={i === 1 ? '30px' : '38px'} />
                            <Bar w="10px" />
                        </div>
                    ))}
                </div>

                {/* Totals */}
                <div className="ml-auto w-[44px] space-y-[2px]">
                    <div className="flex justify-between">
                        <Bar w="14px" />
                        <Bar w="10px" />
                    </div>
                    <div
                        className="flex justify-between pt-[2px]"
                        style={{
                            borderTop: isClassic ? `1.5px double ${INK}` : `0.5px solid ${LINE}`,
                        }}
                    >
                        <div className="rounded-[1px]" style={{ width: 14, height: 2, backgroundColor: INK }} />
                        <div className="rounded-[1px]" style={{ width: 12, height: 2, backgroundColor: INK }} />
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="mt-auto space-y-[2px] px-[7px] pb-[6px]">
                <div style={{ borderTop: `0.5px solid ${isMinimal ? '#F3F4F6' : TEXT}` }} className="pt-[3px]">
                    <Bar w="40px" />
                </div>
            </div>
        </div>
    );
}
