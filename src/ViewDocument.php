<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

/** Portable view definition. Rebuild under the current catalog on every read. */
final readonly class ViewDocument
{
    /** @param non-empty-list<Block> $blocks
     * @param array<string, mixed> $state
     */
    private function __construct(public array $blocks, public array $state)
    {
    }

    /** @param array<array-key, mixed> $input */
    public static function from(array $input, DataCatalog $catalog): self
    {
        $state = $input['state'] ?? [];
        if (1 !== ($input['version'] ?? null) || !is_array($state)) {
            throw new \UnexpectedValueException('Invalid view.');
        }
        $filterState = $state['filters'] ?? [];
        $gridState = $state['grids'] ?? [];
        if (!is_array($filterState) || !is_array($gridState)) {
            throw new \UnexpectedValueException('Invalid state.');
        }
        $blocks = $catalog->restore($input['blocks'] ?? null);
        $filters = $grids = [];
        foreach ($blocks as $slot => $block) {
            $source = $block->options['dataset'] ?? null;
            if (null === $source) {
                continue;
            }
            $values = $filterState[$source] ?? [];
            if (!is_array($values)) {
                throw new \UnexpectedValueException('Invalid filters.');
            }
            $schema = isset(SourceSchema::WIDGETS[$block->kind]) ? $catalog->resource($source) : null;
            if (null !== $schema) {
                $filters[$source] = $schema->filters($values);
            } else {
                foreach (['query', 'location', 'category', 'status', 'month', 'assigned', 'period'] as $field) {
                    if (!isset($values[$field])) {
                        continue;
                    }
                    $value = $values[$field];
                    if (!is_string($value) || mb_strlen($value) > 120
                        || ('period' === $field && !in_array($value, ['all', 'today', 'last30', 'next30'], true))
                        || ('assigned' === $field && !in_array($value, ['all', '@currentUser'], true))) {
                        throw new \UnexpectedValueException('Invalid filter value.');
                    }
                    $filters[$source][$field] = $value;
                }
            }
            if (!in_array($block->kind, ['DataGrid', 'SchemaGrid'], true) || !isset($gridState[$slot])) {
                continue;
            }
            $grid = $gridState[$slot];
            if (!is_array($grid) || !is_bool($grid['asc'] ?? null) || !is_int($grid['page'] ?? null)
                || $grid['page'] < 1 || $grid['page'] > 1000000 || !in_array($grid['size'] ?? null, [5, 10, 25, 50], true)
                || !in_array($grid['key'] ?? null, null !== $schema ? ($schema->enabled('sortable') ?: ['']) : ['id', 'date', 'category', 'subject', 'location', 'status', 'amount'], true)) {
                throw new \UnexpectedValueException('Invalid grid.');
            }
            $grids[$slot] = array_intersect_key($grid, array_flip(['asc', 'page', 'size', 'key']));
        }

        return new self($blocks, ['filters' => $filters, 'grids' => $grids]);
    }

    public function encode(): string
    {
        return json_encode(['version' => 1, 'blocks' => $this->blocks, 'state' => $this->state], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }

    public static function decode(string $json, DataCatalog $catalog): self
    {
        $data = json_decode($json, true, 12, JSON_THROW_ON_ERROR);
        if (!is_array($data)) {
            throw new \UnexpectedValueException('Invalid document.');
        }

        return self::from($data, $catalog);
    }
}
