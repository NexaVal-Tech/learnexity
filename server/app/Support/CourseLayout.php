<?php

namespace App\Support;

/**
 * Course details page layout: which sections show, and in what order.
 *   { main: [{key, show}], side: [{key, show}] }
 * Main column accepts every section; the narrow sidebar only the small ones.
 * Unknown keys are dropped, missing ones are added back (shown) in their
 * default place, so the page can never lose a section by accident.
 */
class CourseLayout
{
    public const MAIN_DEFAULT = ['who', 'learn', 'tools', 'build', 'job_roles', 'industries', 'instructors', 'next', 'commitment'];
    public const SIDE_DEFAULT = ['includes', 'structure', 'salary', 'validation'];
    /** Sections small enough to sit in the sidebar. */
    public const SIDE_CAPABLE = ['includes', 'structure', 'salary', 'validation'];

    public static function defaults(): array
    {
        return [
            'main' => array_map(fn ($k) => ['key' => $k, 'show' => true], self::MAIN_DEFAULT),
            'side' => array_map(fn ($k) => ['key' => $k, 'show' => true], self::SIDE_DEFAULT),
        ];
    }

    public static function sanitize($input): array
    {
        $all = array_merge(self::MAIN_DEFAULT, self::SIDE_DEFAULT);
        $seen = [];
        $out = ['main' => [], 'side' => []];

        foreach (['main', 'side'] as $col) {
            $list = is_array($input[$col] ?? null) ? $input[$col] : [];
            foreach (array_slice($list, 0, 30) as $item) {
                $key = is_array($item) ? (string) ($item['key'] ?? '') : '';
                if (!in_array($key, $all, true) || isset($seen[$key])) continue;
                if ($col === 'side' && !in_array($key, self::SIDE_CAPABLE, true)) $col2 = 'main'; else $col2 = $col;
                $out[$col2][] = ['key' => $key, 'show' => filter_var($item['show'] ?? true, FILTER_VALIDATE_BOOLEAN)];
                $seen[$key] = true;
            }
        }

        // Anything missing goes back to its default column, shown.
        foreach (self::MAIN_DEFAULT as $k) if (!isset($seen[$k])) $out['main'][] = ['key' => $k, 'show' => true];
        foreach (self::SIDE_DEFAULT as $k) if (!isset($seen[$k])) $out['side'][] = ['key' => $k, 'show' => true];

        return $out;
    }
}
