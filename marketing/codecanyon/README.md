# CodeCanyon submission assets

These files are for the CodeCanyon upload form. They are not part of the buyer download, because `modrix:package` excludes `marketing/`.

| Upload field | File |
|---|---|
| Thumbnail (80×80) | `thumbnail-80x80.png` |
| Inline preview image (590×300 JPG) | `inline-preview-590x300.jpg` |
| Screenshots (zip these) | `screenshots/*.png` (1440×900, demo data) |
| Title, short and full description | `listing.md` (text) and `listing-description.html` (HTML for CodeCanyon) |
| Main file (zip) | `dist/modrixcrm-codecanyon-v1.0.0.zip`, built by `php artisan modrix:package` |

To re-render the images, open `src/inline-preview.html` and `src/thumbnail.html` in a browser at exactly 590×300 and 80×80, or capture them with a headless browser.
