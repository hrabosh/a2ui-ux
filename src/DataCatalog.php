<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Hrabosh\A2uiBundle\Data\DataSourceRegistry;

/** The model, the stream parser and the bundle share the same scalar option allowlist. */
final readonly class DataCatalog
{
    /** @param list<string> $datasets
     * @param list<string> $locations
     * @param list<string> $months
     */
    public function __construct(
        public array $datasets = [],
        private array $locations = [],
        private array $months = [],
    ) {
    }

    /**
     * @param list<string> $locations
     * @param list<string> $months
     */
    public static function fromRegistry(DataSourceRegistry $registry, array $locations, array $months): self
    {
        return new self($registry->names(), $locations, $months);
    }

    public function block(mixed $raw): Block
    {
        return Block::from($raw, $this);
    }

    /** @return non-empty-list<Block> */
    public function restore(mixed $blocks): array
    {
        if (!is_array($blocks) || !array_is_list($blocks) || !$blocks || count($blocks) > Block::LIMIT) {
            throw new \UnexpectedValueException('Expected a non-empty, bounded view.');
        }

        return array_map($this->block(...), $blocks);
    }

    private const array GROUPS = ['category', 'status', 'location'];
    private const array MEASURES = ['amount', 'count'];

    public const array OPTIONS = [
        'DataFilters' => ['location' => [], 'month' => [], 'query' => []],
        'DataMetrics' => [],
        'DataTrend' => ['measure' => self::MEASURES],
        'DataBars' => ['group' => self::GROUPS, 'measure' => self::MEASURES],
        'DataBoard' => ['group' => self::GROUPS],
        'DataGrid' => ['sort' => ['newest', 'oldest', 'highest', 'lowest', 'name'], 'pageSize' => ['5', '10', '25', '50']],
    ];

    /** @return array<string, list<string>> */
    public function fields(string $kind): array
    {
        $fields = self::OPTIONS[$kind];
        if ('DataFilters' === $kind) {
            $fields['location'] = $this->locations ? ['all', ...$this->locations] : [];
            $fields['month'] = $this->months ? ['all', ...$this->months] : [];
        }

        return ['dataset' => $this->datasets] + $fields;
    }

    /**
     * @param array<mixed> $input
     * @return array<string, string>
     */
    public function validate(string $kind, array $input): array
    {
        $fields = $this->fields($kind);
        if ([] === $this->datasets || count($input) !== count($fields)) {
            throw new \UnexpectedValueException('Invalid data fields.');
        }
        $out = [];
        foreach ($fields as $name => $allowed) {
            $value = $input[$name] ?? null;
            if (!is_string($value) || mb_strlen($value) > 80 || ([] !== $allowed && !in_array($value, $allowed, true))) {
                throw new \UnexpectedValueException('Invalid data option.');
            }
            $out[$name] = $value;
        }

        return $out;
    }
}
