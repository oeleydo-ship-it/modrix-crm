<?php

namespace App\Services;

abstract class PdfDocumentBuilder
{
    /**
     * Wrap plain text to a maximum line width after sanitizing for WinAnsi encoding.
     *
     * @return array<int, string>
     */
    protected function wrapText(string $text, int $maxChars): array
    {
        $clean = $this->sanitizePdfText($text);
        $wrapped = wordwrap($clean, $maxChars, "\n", true);

        return array_values(array_filter(explode("\n", $wrapped), fn ($l) => $l !== ''));
    }

    protected function truncate(string $text, int $maxChars): string
    {
        $clean = $this->sanitizePdfText($text);
        if (strlen($clean) <= $maxChars) {
            return $clean;
        }

        return substr($clean, 0, max(1, $maxChars - 3)).'...';
    }

    protected function sanitizePdfText(string $text): string
    {
        $replacements = [
            '—' => '-',
            '–' => '-',
            '•' => '-',
            '“' => '"',
            '”' => '"',
            '’' => "'",
            '‘' => "'",
            '…' => '...',
            '°' => ' deg ',
            "\t" => '    ',
        ];
        $str = strtr($text, $replacements);
        $converted = @iconv('UTF-8', 'ISO-8859-1//TRANSLIT//IGNORE', $str);

        return $converted !== false ? $converted : preg_replace('/[^\x20-\x7E]/', '', $str);
    }

    protected function escapePdfLiteral(string $text): string
    {
        $clean = $this->sanitizePdfText($text);

        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $clean);
    }

    protected function pdfText(float $x, float $y, string $font, float $size, string $text): string
    {
        return sprintf('BT /%s %.2f Tf %.2f %.2f Td (%s) Tj ET', $font, $size, $x, $y, $this->escapePdfLiteral($text));
    }

    protected function pdfTextRight(float $rightX, float $y, string $font, float $size, string $text): string
    {
        $clean = $this->sanitizePdfText($text);
        $approxWidth = strlen($clean) * ($size * 0.52);
        $x = max(50.0, $rightX - $approxWidth);

        return $this->pdfText($x, $y, $font, $size, $clean);
    }

    /**
     * Assemble a valid %PDF-1.4 document with multiple pages and standard Type1 Helvetica fonts.
     *
     * @param  array<int, string>  $pageStreams
     */
    protected function compilePdfPages(array $pageStreams, string $footerLeft): string
    {
        $totalPages = count($pageStreams);
        $objects = [];

        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
        $objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>';
        $objects[6] = '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>';
        $objects[7] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>';
        $objects[8] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>';

        $kids = [];
        $nextObjId = 9;

        foreach ($pageStreams as $idx => $streamBody) {
            $pageNum = $idx + 1;
            $footer = implode("\n", [
                '0.85 0.87 0.90 RG 0.5 w',
                '50 45 m 562 45 l S',
                '0.45 0.48 0.52 rg',
                $this->pdfText(50, 32, 'F1', 8, $footerLeft),
                $this->pdfTextRight(562, 32, 'F1', 8, "Page {$pageNum} of {$totalPages}"),
            ]);

            $fullStream = $streamBody."\n".$footer;
            $pageObjId = $nextObjId++;
            $contentObjId = $nextObjId++;

            $kids[] = "{$pageObjId} 0 R";
            $objects[$pageObjId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R /F6 8 0 R >> >> /Contents %d 0 R >>',
                $contentObjId
            );
            $objects[$contentObjId] = sprintf(
                "<< /Length %d >>\nstream\n%s\nendstream",
                strlen($fullStream),
                $fullStream
            );
        }

        $objects[2] = sprintf(
            '<< /Type /Pages /Kids [%s] /Count %d >>',
            implode(' ', $kids),
            $totalPages
        );

        ksort($objects);

        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [];

        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$body}\nendobj\n";
        }

        $xrefOffset = strlen($pdf);
        $maxId = max(array_keys($objects));

        $pdf .= "xref\n";
        $pdf .= '0 '.($maxId + 1)."\n";
        $pdf .= "0000000000 65535 f \n";

        for ($i = 1; $i <= $maxId; $i++) {
            $offset = $offsets[$i] ?? 0;
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }

        $pdf .= "trailer\n";
        $pdf .= sprintf("<< /Size %d /Root 1 0 R >>\n", $maxId + 1);
        $pdf .= "startxref\n{$xrefOffset}\n%%EOF";

        return $pdf;
    }
}
