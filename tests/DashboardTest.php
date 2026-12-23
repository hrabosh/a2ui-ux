<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Tests;

use Hrabosh\A2uiUx\Block;
use Hrabosh\A2uiUx\BlockStream;
use Hrabosh\A2uiUx\Dashboard;
use Hrabosh\A2uiUx\DataCatalog;
use PHPUnit\Framework\TestCase;

final class DashboardTest extends TestCase
{
    public function testCatalogAndStreamUseOnlyHostSourcesWithoutReadingRecords(): void
    {
        $kernel = new FixtureKernel('test', true);
        $kernel->boot();
        try {
            $services = $kernel->getContainer()->get('test.service_container');
            $catalog = $services->get(DataCatalog::class);
            $dashboard = $services->get(Dashboard::class);
            self::assertSame(['reports'], $catalog->datasets);
            self::assertSame(['all', 'London'], $catalog->fields('DataFilters')['location']);
            $blocks = [];
            foreach (DataCatalog::OPTIONS as $kind => $fields) {
                $raw = ['kind' => $kind, 'title' => 'Reports', 'dataset' => 'reports'];
                foreach ($fields as $key => $values) {
                    $raw[$key] = $catalog->fields($kind)[$key][0] ?? '"&<script>';
                }
                $blocks[] = $catalog->block($raw);
            }
            $parser = new BlockStream($catalog);
            $updates = iterator_to_array($parser->push(json_encode(['blocks' => $blocks], JSON_THROW_ON_ERROR)));
            $parser->finish();
            self::assertEquals($blocks, array_column($updates, 'block'));
            $screen = $dashboard->render($blocks, 'report');
            self::assertStringContainsString('data-controller="a2ui-dashboard"', $screen['html']);
            self::assertStringContainsString('data-a2ui-dashboard-url-value="/reports/snapshots"', $screen['html']);
            self::assertStringNotContainsString('<script>', $screen['html']);
            self::assertStringContainsString('data-a2ui-surface="report"', $screen['html']);
            foreach ($blocks as $block) {
                self::assertStringContainsString('data-kind="' . $block->kind . '"', $screen['html']);
            }
            $saved = $catalog->restore(json_decode(json_encode($blocks, JSON_THROW_ON_ERROR), true, 12, JSON_THROW_ON_ERROR));
            self::assertEquals($blocks, $saved);
            $edit = $dashboard->replace($saved, 1, $saved[0], 'report');
            self::assertSame($saved[0], $edit['blocks'][0]);
            self::assertSame($saved[0], $edit['blocks'][1]);
            self::assertSame('part_1', $edit['patch']['updateComponents']['components'][0]['id']);
            self::assertCount(1, $edit['patch']['updateComponents']['components']);
            self::assertSame(1, Block::schema($catalog, true)['properties']['blocks']['maxItems']);
            $this->expectException(\UnexpectedValueException::class);
            $catalog->block(['kind' => 'DataMetrics', 'title' => 'Unknown', 'dataset' => 'elsewhere']);
        } finally {
            $kernel->shutdown();
        }
    }

    public function testNoDataBlocksAreAdvertisedWithoutProviders(): void
    {
        self::assertCount(1, Block::schema()['properties']['blocks']['items']['anyOf']);
        $this->expectException(\UnexpectedValueException::class);
        Block::from(['kind' => 'DataMetrics', 'title' => 'No providers', 'dataset' => 'reports']);
    }
}
