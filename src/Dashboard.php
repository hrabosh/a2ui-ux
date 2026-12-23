<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Symfony\UX\TwigComponent\ComponentRendererInterface;

final readonly class Dashboard
{
    public const string CATALOG = 'urn:hrabosh:a2ui-ux:1';
    private const string BASIC = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

    public function __construct(private ComponentRendererInterface $renderer)
    {
    }

    /**
     * @param non-empty-list<Block> $blocks
     * @return array{html: string, surface: array<string, mixed>}
     */
    public function render(array $blocks, string $surfaceId = 'dashboard'): array
    {
        $children = [];
        $nodes = [];
        foreach ($blocks as $index => $block) {
            $id = 'part_' . $index;
            $children[] = $id;
            $node = ['id' => $id, 'component' => $block->kind, '@catalogId' => self::CATALOG, 'title' => $block->title];
            foreach ($block->items as $i => $item) {
                $node['label' . ($i + 1)] = $item['label'];
                $node['value' . ($i + 1)] = $item['value'];
            }
            $nodes[] = $node + $block->options;
        }

        $root = ['id' => 'root', 'component' => 'Column', 'children' => $children];
        $surface = ['version' => '1.0', 'createSurface' => [
            'surfaceId' => $surfaceId, 'catalogId' => self::BASIC, 'components' => [$root, ...$nodes],
        ]];

        return ['html' => $this->renderer->createAndRender('A2uiDashboard', ['json' => json_encode($surface, JSON_THROW_ON_ERROR)]), 'surface' => $surface];
    }

}
