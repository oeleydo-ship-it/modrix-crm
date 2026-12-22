/** What a website field accepts: "example.com" or a full http(s) address. The server checks the same. */
export const WEBSITE_PATTERN = '(https?:\\/\\/)?[^\\s\\/:]+\\.\\S+';

export const WEBSITE_HINT = 'For example, example.com';

/** Address to open. Only web links: a saved "javascript:" value must not run. */
export function websiteUrl(value: string | null | undefined): string | undefined {
    const website = (value ?? '').trim();
    if (!website) return undefined;
    return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}
