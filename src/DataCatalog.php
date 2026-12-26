<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Hrabosh\A2uiBundle\Data\DataSourceRegistry;
use Hrabosh\A2uiBundle\Data\SchemaSourceInterface;

/** The model, the stream parser and the bundle share the same scalar option allowlist. */
final readonly class DataCatalog
{
    /** @param list<string> $datasets
     * @param list<string> $locations
     * @param array<string, \Closure(): SchemaSourceInterface> $resources
     * @param list<string> $months
     */
    public function __construct(
        public array $datasets = [],
        private array $locations = [],
        private array $months = [],
        private array $resources = [],
    ) {
    }

    /**
     * @param list<string> $locations
     * @param list<string> $months
     * @param list<string> $schemaNames
     */
    public static function fromRegistry(DataSourceRegistry $registry, array $locations, array $months, array $schemaNames = []): self
    {
        $datasets = array_values(array_diff($registry->names(), $schemaNames));
        $resources = [];
        foreach ($schemaNames as $name) {
            $resources[$name] = static function () use ($registry, $name): SchemaSourceInterface {
                $source = $registry->get($name);

                return $source instanceof SchemaSourceInterface ? $source : throw new \UnexpectedValueException('Expected a schema source.');
            };
        }

        return new self($datasets, $locations, $months, $resources);
    }

    /** @return iterable<string, SourceSchema> */
    public function aiSchemas(): iterable
    {
        foreach ($this->resources as $name => $source) {
            try {
                $schema = $source()->aiSchema();
            } catch (\DomainException) {
                continue;
            }
            if ($schema) {
                yield $name => new SourceSchema($name, $schema);
            }
        }
    }

    public function resource(string $name, bool $forModel = false): SourceSchema
    {
        $source = ($this->resources[$name] ?? throw new \UnexpectedValueException('Unknown schema source.'))();
        try {
            return new SourceSchema($name, $forModel ? $source->aiSchema() : $source->schema());
        } catch (\DomainException $e) {
            throw new \UnexpectedValueException('Unavailable source.', previous: $e);
        }
    }

    /** @return non-empty-list<Block> */
    public function dashboard(string $name, string $locale = 'en'): array
    {
        $schema = $this->resource($name, true);
        $blocks = [];
        $czech = str_starts_with($locale, 'cs');
        foreach ($schema->widgets() as $kind => $fields) {
            $options = array_map(static fn (array $choices): string => $choices[0], $fields);
            $title = match ($kind) {
                'SchemaFilters' => $czech ? 'Filtry' : 'Filters',
                'SchemaMetrics' => $czech ? 'Souhrn' : 'Summary',
                'SchemaBars' => ($czech ? 'Záznamy podle ' : 'Records by ') . $options['group'],
                default => ucfirst($name),
            };
            $blocks[] = $this->block(['kind' => $kind, 'title' => $title] + $options);
        }

        return $blocks ?: throw new \UnexpectedValueException('No visible fields.');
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
        if (isset(SourceSchema::WIDGETS[$kind])) {
            // The component resolver is shared. Check per-source choices again in validate().
            return array_fill_keys(['dataset', ...SourceSchema::WIDGETS[$kind]], []);
        }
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
        $name = $input['dataset'] ?? null;
        if (isset(SourceSchema::WIDGETS[$kind]) && is_string($name)) {
            $fields = $this->resource($name, true)->widgets()[$kind] ?? throw new \UnexpectedValueException('Unavailable widget.');
        } elseif (isset(self::OPTIONS[$kind]) && $this->datasets) {
            $fields = $this->fields($kind);
        } else {
            throw new \UnexpectedValueException('Invalid source.');
        }
        if (count($input) !== count($fields)) {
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
