import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface CanvasFrameProps {
    /** When false the children render inline (desktop canvas). */
    enabled: boolean;
    backgroundColor?: string;
    textColor?: string;
    title?: string;
    children: React.ReactNode;
}

const FRAME_DOC =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>';

function isEditableTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el || typeof el !== 'object') return false;
    return (
        Boolean(el.isContentEditable) ||
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT'
    );
}

/**
 * Renders the builder canvas inside a same-origin iframe sized to the chosen device,
 * so Tailwind's responsive breakpoints (sm/md/lg) and vw units respond to the device
 * width instead of the browser window. Children stay in the same React tree through a
 * portal, so editing, selection and drag & drop keep working.
 */
export default function CanvasFrame({
    enabled,
    backgroundColor,
    textColor,
    title = 'Device preview',
    children,
}: CanvasFrameProps) {
    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const [mountNode, setMountNode] = useState<HTMLElement | null>(null);

    // Prepare the frame document: copy stylesheets, mirror new ones, auto-size height.
    useEffect(() => {
        if (!enabled) {
            setMountNode(null);
            return;
        }
        const iframe = iframeRef.current;
        if (!iframe) return;

        let cleanup: (() => void) | null = null;

        const setup = () => {
            const doc = iframe.contentDocument;
            const win = iframe.contentWindow;
            if (!doc || !win || !doc.body) return;
            // Only the srcdoc document is ours; the initial about:blank is replaced on load.
            if (win.location.href !== 'about:srcdoc') return;
            cleanup?.();
            cleanup = null;

            const copied = new Map<Node, Node>();
            const copyNode = (node: Node) => {
                if (
                    !(node instanceof HTMLStyleElement) &&
                    !(node instanceof HTMLLinkElement && node.rel === 'stylesheet')
                ) {
                    return;
                }
                const clone = node.cloneNode(true);
                copied.set(node, clone);
                doc.head.appendChild(clone);
            };
            document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(copyNode);

            const headObserver = new MutationObserver((mutations) => {
                for (const m of mutations) {
                    m.addedNodes.forEach(copyNode);
                    m.removedNodes.forEach((n) => {
                        const clone = copied.get(n);
                        if (clone && clone.parentNode) clone.parentNode.removeChild(clone);
                        copied.delete(n);
                    });
                    if (m.type === 'characterData' || m.type === 'childList') {
                        const styleEl = (m.target instanceof HTMLStyleElement
                            ? m.target
                            : m.target.parentNode) as Node | null;
                        const clone = styleEl ? copied.get(styleEl) : undefined;
                        if (styleEl instanceof HTMLStyleElement && clone) {
                            (clone as HTMLStyleElement).textContent = styleEl.textContent;
                        }
                    }
                }
            });
            headObserver.observe(document.head, { childList: true, subtree: true, characterData: true });

            doc.documentElement.lang = document.documentElement.lang || 'en';
            doc.body.style.margin = '0';
            doc.body.style.overflow = 'hidden';

            const root = doc.createElement('div');
            root.setAttribute('data-pb-frame-root', '1');
            doc.body.appendChild(root);

            // Grow the iframe to its content so the outer canvas scroller keeps scrolling.
            const resize = () => {
                iframe.style.height = `${Math.max(root.scrollHeight, 120)}px`;
            };
            const resizeObserver = new ResizeObserver(resize);
            resizeObserver.observe(root);
            resize();

            // Keyboard shortcuts are registered on the parent window; forward them.
            const onKeyDown = (e: KeyboardEvent) => {
                const isMod = e.ctrlKey || e.metaKey;
                if (isEditableTarget(e.target) && !(isMod && e.key.toLowerCase() === 's')) {
                    return;
                }
                const forwarded = new KeyboardEvent('keydown', {
                    key: e.key,
                    code: e.code,
                    ctrlKey: e.ctrlKey,
                    metaKey: e.metaKey,
                    shiftKey: e.shiftKey,
                    altKey: e.altKey,
                    bubbles: true,
                    cancelable: true,
                });
                window.dispatchEvent(forwarded);
                if (forwarded.defaultPrevented) e.preventDefault();
            };
            win.addEventListener('keydown', onKeyDown);

            setMountNode(root);

            cleanup = () => {
                headObserver.disconnect();
                resizeObserver.disconnect();
                win.removeEventListener('keydown', onKeyDown);
                copied.forEach((clone) => clone.parentNode?.removeChild(clone));
                copied.clear();
                root.remove();
            };
        };

        if (iframe.contentDocument?.readyState === 'complete' && iframe.contentDocument.body) {
            setup();
        }
        iframe.addEventListener('load', setup);

        return () => {
            iframe.removeEventListener('load', setup);
            cleanup?.();
            cleanup = null;
            setMountNode(null);
        };
    }, [enabled]);

    // Keep the frame body colours in step with the page theme.
    useEffect(() => {
        const body = mountNode?.ownerDocument?.body;
        if (!body) return;
        body.style.backgroundColor = backgroundColor || '#FFFFFF';
        body.style.color = textColor || '#0F172A';
    }, [mountNode, backgroundColor, textColor]);

    if (!enabled) {
        return <>{children}</>;
    }

    return (
        <>
            <iframe
                ref={iframeRef}
                title={title}
                srcDoc={FRAME_DOC}
                className="block w-full border-0"
                style={{ height: 600 }}
            />
            {mountNode && createPortal(children, mountNode)}
        </>
    );
}

/** Finds an element by selector in the canvas, looking inside the device frame too. */
export function queryCanvas(container: HTMLElement | null, selector: string): Element | null {
    if (!container) return null;
    const direct = container.querySelector(selector);
    if (direct) return direct;
    const frame = container.querySelector('iframe');
    return frame?.contentDocument?.querySelector(selector) ?? null;
}
