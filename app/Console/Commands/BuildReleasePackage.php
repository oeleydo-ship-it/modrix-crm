<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use ZipArchive;

/**
 * Builds the CodeCanyon download: one zip holding the documentation and an
 * "upload" folder with the ready-to-install application (vendor and built
 * assets included, so buyers need neither Composer nor Node).
 */
class BuildReleasePackage extends Command
{
    protected $signature = 'modrix:package
        {--release= : Version label for the file name (defaults to version.json)}
        {--output=dist : Folder, relative to the project, that receives the zip}';

    protected $description = 'Build the clean CodeCanyon release zip (documentation + upload folder).';

    /** Paths (relative to the project root, forward slashes) never shipped. */
    private const EXCLUDE_PREFIXES = [
        '.git/',
        '.github/',
        '.idea/',
        '.vscode/',
        '.fleet/',
        '.zed/',
        '.claude/',
        'node_modules/',
        'dist/',
        'tests/',
        'documentation/',
        'marketing/',
        'public/hot',
        'public/storage',
        'storage/logs/',
        'storage/framework/cache/data/',
        'storage/framework/sessions/',
        'storage/framework/views/',
        'storage/framework/testing/',
        'storage/app/public/',
        'storage/app/private/',
        'storage/app/installed.lock',
        'storage/app/installer.json',
        'storage/pail/',
        'bootstrap/cache/config.php',
        'bootstrap/cache/routes-v7.php',
        'bootstrap/cache/services.php',
        'bootstrap/cache/packages.php',
        'bootstrap/cache/events.php',
    ];

    /** File names never shipped wherever they appear. */
    private const EXCLUDE_NAMES = [
        '.env',
        '.env.backup',
        '.env.production',
        '.env.testing',
        '.phpunit.result.cache',
        '.DS_Store',
        'Thumbs.db',
        'auth.json',
        'phpunit.xml',
        '-w',
    ];

    /** Extensions never shipped (local databases, logs, keys). */
    private const EXCLUDE_EXTENSIONS = ['sqlite', 'sqlite-journal', 'sqlite-wal', 'sqlite-shm', 'log', 'key', 'pem'];

    public function handle(): int
    {
        $root = base_path();
        $release = (string) ($this->option('release') ?: app(\App\Services\VersionService::class)->codeVersion());
        $outDir = $root.DIRECTORY_SEPARATOR.trim((string) $this->option('output'), '/\\');

        if (! File::exists(public_path('build/manifest.json'))) {
            $this->error('public/build/manifest.json is missing. Run "npm run build" first so buyers get compiled assets.');

            return self::FAILURE;
        }
        if (! File::exists(base_path('vendor/autoload.php'))) {
            $this->error('vendor/ is missing. Run "composer install --no-dev --optimize-autoloader" first.');

            return self::FAILURE;
        }
        if (! File::exists(base_path('documentation/index.html'))) {
            $this->error('documentation/index.html is missing.');

            return self::FAILURE;
        }

        File::ensureDirectoryExists($outDir);
        $zipPath = $outDir.DIRECTORY_SEPARATOR."modrixcrm-codecanyon-v{$release}.zip";
        if (File::exists($zipPath)) {
            File::delete($zipPath);
        }

        $zip = new ZipArchive;
        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            $this->error("Could not create {$zipPath}");

            return self::FAILURE;
        }

        $count = $this->addTree($zip, $root, 'upload', fn (string $rel) => $this->shouldShip($rel));
        $docs = $this->addTree($zip, $root.DIRECTORY_SEPARATOR.'documentation', 'documentation', fn () => true);

        // Keep the writable folders Laravel needs, as empty directories.
        foreach ([
            'storage/app/public', 'storage/app/private', 'storage/framework/cache/data',
            'storage/framework/sessions', 'storage/framework/views', 'storage/logs',
        ] as $dir) {
            $zip->addFromString("upload/{$dir}/.gitignore", "*\n!.gitignore\n");
        }

        $zip->addFromString('README.txt', $this->readme($release));
        $zip->close();

        $size = round(filesize($zipPath) / 1048576, 1);
        $this->info("Built {$zipPath}");
        $this->line("  {$count} application files, {$docs} documentation files, {$size} MB");

        return self::SUCCESS;
    }

    public function shouldShip(string $rel): bool
    {
        $rel = str_replace('\\', '/', $rel);
        foreach (self::EXCLUDE_PREFIXES as $prefix) {
            if ($rel === rtrim($prefix, '/') || str_starts_with($rel, $prefix)) {
                return false;
            }
        }
        $name = basename($rel);
        if (in_array($name, self::EXCLUDE_NAMES, true)) {
            return false;
        }
        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        if (in_array($ext, self::EXCLUDE_EXTENSIONS, true)) {
            return false;
        }
        // Dev-only vendor binaries/tests are fine to ship, but not other projects' VCS data.
        if (str_contains($rel, '/.git/')) {
            return false;
        }

        return true;
    }

    private function addTree(ZipArchive $zip, string $base, string $prefix, callable $filter): int
    {
        $count = 0;
        $baseLen = strlen($base) + 1;
        // Prune excluded folders (node_modules, .git...) instead of walking them.
        $directory = new RecursiveDirectoryIterator($base, RecursiveDirectoryIterator::SKIP_DOTS);
        $pruned = new \RecursiveCallbackFilterIterator(
            $directory,
            function (\SplFileInfo $file) use ($filter, $baseLen): bool {
                $rel = str_replace('\\', '/', substr($file->getPathname(), $baseLen));

                return ! $file->isLink() && $filter($file->isDir() ? $rel.'/' : $rel) && $filter($rel);
            },
        );
        $iterator = new RecursiveIteratorIterator($pruned, RecursiveIteratorIterator::SELF_FIRST);

        foreach ($iterator as $file) {
            $rel = str_replace('\\', '/', substr($file->getPathname(), $baseLen));
            if ($file->isDir()) {
                $zip->addEmptyDir("{$prefix}/{$rel}");

                continue;
            }
            $zip->addFile($file->getPathname(), "{$prefix}/{$rel}");
            $count++;
        }

        return $count;
    }

    private function readme(string $release): string
    {
        return <<<TXT
        ModrixCRM {$release}
        ====================

        documentation/index.html   Open in your browser: installation, SaaS setup and module guides.
        upload/                    The application. Upload the CONTENTS of this folder to your server.

        Quick start
        1. Upload the contents of "upload/" to your server.
        2. Point your domain's document root to the "public" folder.
        3. Create an empty MySQL/MariaDB or PostgreSQL database.
        4. Open your domain in a browser; the installer starts automatically.

        Full step-by-step instructions are in documentation/index.html.
        TXT;
    }
}
