<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

/** Immutable snapshot for one operation. Never retain across requests or identities. */
final readonly class SourceSchema
{
    public const array WIDGETS = [
        'SchemaFilters' => [],
        'SchemaMetrics' => [],
        'SchemaBars' => ['group', 'measure'],
        'SchemaGrid' => ['sort', 'direction', 'pageSize'],
    ];

    /** @param array<string, mixed> $fields */
    public function __construct(public string $name, public array $fields)
    {
        foreach ($fields as $key => $field) {
            if (!preg_match('/\A[a-zA-Z_][a-zA-Z0-9_]{0,62}\z/', $key)
                || in_array($key, ['__proto__', 'prototype', 'constructor'], true)
                || !is_array($field) || !is_string($field['type'] ?? null)) {
                throw new \UnexpectedValueException('Invalid field metadata.');
            }
        }
    }

    /** @return list<string> */
    public function enabled(string $flag): array
    {
        return array_keys(array_filter($this->fields, static fn ($field): bool => is_array($field) && true === ($field[$flag] ?? false)));
    }

    /** @return array<string, array<string, list<string>>> */
    public function widgets(): array
    {
        if (!$this->fields) {
            return [];
        }
        $base = ['dataset' => [$this->name]];
        $widgets = [];
        if ($this->enabled('searchable') || $this->enabled('filterable')) {
            $widgets['SchemaFilters'] = $base;
        }
        $widgets['SchemaMetrics'] = $base;
        if ($groups = $this->enabled('groupable')) {
            $measures = ['count'];
            foreach ($this->fields as $name => $field) {
                if (is_array($field) && is_array($field['aggregates'] ?? null)) {
                    foreach (['sum', 'avg', 'min', 'max'] as $op) {
                        if (in_array($op, $field['aggregates'], true)) {
                            $measures[] = $op . '_' . $name;
                        }
                    }
                }
            }
            $widgets['SchemaBars'] = $base + ['group' => $groups, 'measure' => $measures];
        }
        $widgets['SchemaGrid'] = $base + [
            'sort' => $this->enabled('sortable') ?: [''], 'direction' => ['asc', 'desc'], 'pageSize' => ['10', '5', '25', '50'],
        ];

        return $widgets;
    }

    /**
     * @param array<array-key, mixed> $values
     * @return array<string, string>
     */
    public function filters(array $values): array
    {
        $allowed = $this->enabled('searchable') ? ['query'] : [];
        foreach ($this->enabled('filterable') as $key) {
            $meta = $this->fields[$key];
            $type = is_array($meta) ? $meta['type'] : null;
            if (in_array($type, ['string', 'ascii_string', 'text', 'boolean'], true)) {
                $allowed[] = 'eq.' . $key;
            } else {
                $allowed[] = 'from.' . $key;
                $allowed[] = 'to.' . $key;
            }
        }
        $result = [];
        foreach ($values as $key => $value) {
            if (!is_string($key) || !in_array($key, $allowed, true) || !is_string($value) || mb_strlen($value) > 120) {
                throw new \UnexpectedValueException('Invalid schema filter.');
            }
            $result[$key] = $value;
        }

        return $result;
    }
}
