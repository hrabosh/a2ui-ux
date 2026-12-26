<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Tests;

use Hrabosh\A2uiBundle\Data\SchemaSourceInterface;
use Hrabosh\A2uiUx\Block;
use Hrabosh\A2uiUx\DataCatalog;
use Hrabosh\A2uiUx\SourceSchema;
use Hrabosh\A2uiUx\ViewDocument;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SourceSchemaTest extends TestCase
{
    private function catalog(): DataCatalog
    {
        $source = $this->createStub(SchemaSourceInterface::class);
        $fields = [
            'zone' => ['type' => 'string', 'groupable' => true, 'filterable' => true],
            'weight' => ['type' => 'decimal', 'sortable' => true, 'filterable' => true, 'aggregates' => ['avg'], 'unit' => 'kg'],
        ];
        $source->method('aiSchema')->willReturn($fields);
        $source->method('schema')->willReturn($fields + ['internal' => ['type' => 'string', 'groupable' => true]]);
        $private = $this->createStub(SchemaSourceInterface::class);
        $private->method('aiSchema')->willThrowException(new \DomainException());

        return new DataCatalog(['orders'], resources: ['scale' => fn () => $source, 'restricted' => fn () => $private]);
    }

    public function testClosedModelChoicesAndAutomaticDashboard(): void
    {
        $catalog = $this->catalog();
        $json = json_encode(Block::schema($catalog), JSON_THROW_ON_ERROR);
        self::assertStringContainsString('avg_weight', $json);
        self::assertStringNotContainsString('sum_weight', $json);
        self::assertStringNotContainsString('internal', $json);
        self::assertStringNotContainsString('restricted', $json);
        $blocks = $catalog->dashboard('scale');
        self::assertSame(array_keys(SourceSchema::WIDGETS), array_column($blocks, 'kind'));
        self::assertSame('weight', $blocks[3]->options['sort']);
        self::assertSame('zone', $blocks[2]->options['group']);
        $state = ['filters' => ['scale' => ['from.weight' => '3']], 'grids' => [
            3 => ['key' => 'weight', 'asc' => false, 'page' => 3, 'size' => 10],
        ]];
        $document = ViewDocument::decode(json_encode(['version' => 1, 'blocks' => $blocks, 'state' => $state], JSON_THROW_ON_ERROR), $catalog);
        self::assertSame($state, $document->state);
    }

    public function testMinimalSourceDoesNotInventSortFiltersOrGroups(): void
    {
        $widgets = (new SourceSchema('events', ['code' => ['type' => 'string']]))->widgets();
        self::assertSame(['SchemaMetrics', 'SchemaGrid'], array_keys($widgets));
        self::assertSame([''], $widgets['SchemaGrid']['sort']);
        $this->expectException(\UnexpectedValueException::class);
        $this->catalog()->resource('scale')->filters(['eq.internal' => 'test']);
    }

    public static function invalid(): iterable
    {
        yield [['dataset' => 'orders']];
        yield [['group' => 'internal']];
        yield [['measure' => 'min_weight']];
        yield [['measure' => 'sum_price']];
        yield [['dataset' => 'restricted']];
        yield [['group' => 'weight']];
        yield [['other' => 'hidden']];
    }

    #[DataProvider('invalid')]
    public function testRejectUnavailableOptions(array $override): void
    {
        $this->expectException(\UnexpectedValueException::class);
        $this->catalog()->block($override + [
            'kind' => 'SchemaBars', 'title' => 'Weight', 'dataset' => 'scale', 'group' => 'zone', 'measure' => 'avg_weight',
        ]);
    }
}
