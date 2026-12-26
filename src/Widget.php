<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Hrabosh\A2uiBundle\Component\ComponentInterface;
use Symfony\Component\OptionsResolver\OptionsResolver;

/** Registered once per widget name. Only scalar options cross the bundle boundary. */
final readonly class Widget implements ComponentInterface
{
    public function __construct(private string $kind, private DataCatalog $catalog = new DataCatalog())
    {
    }

    public function configureOptions(OptionsResolver $resolver): void
    {
        $resolver->setRequired('title')->setAllowedTypes('title', 'string');
        if (isset((DataCatalog::OPTIONS + SourceSchema::WIDGETS)[$this->kind])) {
            foreach ($this->catalog->fields($this->kind) as $field => $choices) {
                $resolver->setRequired($field)->setAllowedTypes($field, 'string');
                if ($choices) {
                    $resolver->setAllowedValues($field, $choices);
                }
            }

            return;
        }

        for ($i = 1; $i <= Block::ROWS; ++$i) {
            foreach (['label', 'value'] as $name) {
                $resolver->setDefined($name . $i)->setAllowedTypes($name . $i, 'string');
            }
        }
    }

    public function getContext(array $options): array
    {
        if (isset((DataCatalog::OPTIONS + SourceSchema::WIDGETS)[$this->kind])) {
            $block = $this->catalog->block(['kind' => $this->kind] + $options);

            return ['kind' => $block->kind, 'title' => $block->title, 'options' => $block->options];
        }

        $items = [];
        for ($i = 1; $i <= Block::ROWS; ++$i) {
            if (isset($options['label' . $i]) || isset($options['value' . $i])) {
                $items[] = ['label' => $options['label' . $i] ?? null, 'value' => $options['value' . $i] ?? null];
            }
        }

        $block = $this->catalog->block(['kind' => $this->kind, 'title' => $options['title'] ?? null, 'items' => $items]);
        $context = ['title' => $block->title, 'items' => $block->items];
        if (!in_array($this->kind, ['Donut', 'LineChart'], true)) {
            return $context + ['kind' => $this->kind];
        }

        $values = [];
        foreach ($block->items as $row) {
            $clean = preg_replace('/[\s\x{00A0}\x{202F}]/u', '', $row['value']) ?? '';
            if (!preg_match('/-?[0-9]+(?:[.,][0-9]+)?/', $clean, $matches)) {
                return $context + ['kind' => 'Table'];
            }
            $number = (float) str_replace(',', '.', $matches[0]);
            if (abs($number) > 1e12 || ('Donut' === $this->kind && $number < 0)) {
                return $context + ['kind' => 'Table'];
            }
            $values[] = $number;
        }
        if ([] === $values || ('Donut' === $this->kind && array_sum($values) <= 0)) {
            return $context + ['kind' => 'Table'];
        }

        $offset = 0.0;
        $points = [];
        $low = min(0.0, min($values));
        $high = max(0.0, max($values));
        $high = $high > $low ? $high : 1;
        foreach ($values as $i => $value) {
            $portion = 'Donut' === $this->kind ? 100 * $value / array_sum($values) : 0.0;
            $points[] = [
                'x' => round(6 + 388 * $i / max(1, count($values) - 1), 2),
                'y' => round(142 - 134 * ($value - $low) / ($high - $low), 2),
                'percent' => round($portion, 3), 'offset' => round($offset, 3),
            ];
            $offset += $portion;
        }

        return $context + ['kind' => $this->kind, 'points' => $points, 'low' => $low, 'high' => $high];
    }
}
