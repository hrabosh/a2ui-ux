<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

/** @phpstan-type Row array{label: string, value: string} */
final readonly class Block implements \JsonSerializable
{
    public const array KINDS = ['Heading', 'Metrics', 'LineChart', 'Donut', 'Table', 'Checklist', 'Timeline', 'Note', 'Form', 'Accordion', 'Progress'];
    public const int LIMIT = 9;
    public const int ROWS = 10;

    /** @return list<string> */
    public static function kinds(): array
    {
        return [...self::KINDS, ...array_keys(DataCatalog::OPTIONS + SourceSchema::WIDGETS)];
    }

    /**
     * @param list<Row> $items
     * @param array<string, string> $options
     */
    private function __construct(public string $kind, public string $title, public array $items, public array $options = [])
    {
    }

    /** @return array<string, mixed> */
    public function jsonSerialize(): array
    {
        return ['kind' => $this->kind, 'title' => $this->title] + ($this->options ?: ['items' => $this->items]);
    }

    public static function from(mixed $raw, DataCatalog $catalog = new DataCatalog()): self
    {
        if (!is_array($raw) || !is_string($raw['kind'] ?? null)
            || !is_string($raw['title'] ?? null) || '' === trim($raw['title']) || mb_strlen($raw['title']) > 130) {
            throw new \UnexpectedValueException('Invalid block.');
        }

        $kind = $raw['kind'];
        if (isset((DataCatalog::OPTIONS + SourceSchema::WIDGETS)[$kind])) {
            $title = $raw['title'];
            unset($raw['title'], $raw['kind']);

            return new self($kind, $title, [], $catalog->validate($kind, $raw));
        }

        if (count($raw) !== 3 || !in_array($kind, self::KINDS, true)
            || !is_array($raw['items'] ?? null) || !array_is_list($raw['items']) || count($raw['items']) > self::ROWS
            || ([] === $raw['items'] && 'Heading' !== $raw['kind'])) {
            throw new \UnexpectedValueException('Invalid block.');
        }

        $items = [];
        foreach ($raw['items'] as $row) {
            if (!is_array($row) || 2 !== count($row) || !is_string($row['label'] ?? null)
                || !is_string($row['value'] ?? null) || mb_strlen($row['label']) > 160 || mb_strlen($row['value']) > 450) {
                throw new \UnexpectedValueException('Invalid row.');
            }
            if ('Progress' === $kind && !preg_match('/^(?:100|[1-9]?[0-9])$/D', $row['value'])) {
                throw new \UnexpectedValueException('Expected an integer between 0 and 100.');
            }
            $items[] = ['label' => $row['label'], 'value' => $row['value']];
        }

        return new self($raw['kind'], $raw['title'], $items);
    }

    /** @return array<string, mixed> */
    public static function schema(DataCatalog $catalog = new DataCatalog(), bool $single = false): array
    {
        $item = self::record(['label' => ['type' => 'string'], 'value' => ['type' => 'string']]);

        $variants = [self::record([
            'kind' => ['type' => 'string', 'enum' => self::KINDS],
            'title' => ['type' => 'string'],
            'items' => ['type' => 'array', 'maxItems' => self::ROWS, 'items' => $item],
        ])];
        foreach ($catalog->datasets ? array_keys(DataCatalog::OPTIONS) : [] as $kind) {
            $properties = ['kind' => ['type' => 'string', 'enum' => [$kind]], 'title' => ['type' => 'string']];
            foreach ($catalog->fields($kind) as $field => $choices) {
                $properties[$field] = ['type' => 'string'] + ($choices ? ['enum' => $choices] : []);
            }
            $variants[] = self::record($properties);
        }

        foreach ($catalog->aiSchemas() as $schema) {
            foreach ($schema->widgets() as $kind => $fields) {
                $properties = ['kind' => ['type' => 'string', 'enum' => [$kind]], 'title' => ['type' => 'string']];
                foreach ($fields as $field => $choices) {
                    $properties[$field] = ['type' => 'string', 'enum' => $choices];
                }
                $variants[] = self::record($properties);
            }
        }

        return self::record(['blocks'  => [
            'type' => 'array', 'minItems' => 1, 'maxItems' => $single ? 1 : self::LIMIT,
            'items' => ['anyOf' => $variants],
        ]]);
    }

    /**
     * @param array<string, mixed> $properties
     * @return array<string, mixed>
     */
    private static function record(array $properties): array
    {
        return ['type' => 'object', 'properties' => $properties, 'required' => array_keys($properties), 'additionalProperties' => false];
    }
}
