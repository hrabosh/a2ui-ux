<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Tests;

use Hrabosh\A2uiUx\Block;
use Hrabosh\A2uiUx\BlockStream;
use Hrabosh\A2uiUx\Dashboard;
use Hrabosh\A2uiUx\DataCatalog;
use Hrabosh\A2uiUx\Widget;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class BlockTest extends TestCase
{
    private const array GRID = [
        'kind' => 'DataGrid', 'title' => 'Návštěvy', 'dataset' => 'visits', 'sort' => 'highest', 'pageSize' => '25',
    ];

    private const array NOTE = ['kind' => 'Note', 'title' => 'Čísla } " \\ {', 'items' => [
        ['label' => 'Výsledek', 'value' => 'Žluťoučký 🦊'], ['label' => 'Další', 'value' => '[1]'],
    ]];

    public function testPreviewPrecedesCompleteBlockEvenWithSingleByteChunks(): void
    {
        $stream = new BlockStream();
        $raw = json_encode(['blocks' => [self::NOTE, self::NOTE]], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $updates = [];
        foreach (str_split($raw) as $byte) {
            foreach ($stream->push($byte) as $update) {
                $updates[] = [$update['complete'], count($update['block']->items)];
            }
        }
        $stream->finish();
        self::assertSame([[false, 1], [false, 2], [true, 2], [false, 1], [false, 2], [true, 2]], $updates);
    }

    public static function invalidStreams(): iterable
    {
        yield 'empty' => ['{"blocks":[]}'];
        yield 'other structure' => ['{"fake":' . json_encode([self::NOTE]) . '}'];
        yield 'unsupported widget' => ['{"blocks":[{"kind":"HTML","title":"HTML","items":[]}]}'];
        yield 'truncated after preview' => ['{"blocks":[' . json_encode(self::NOTE)];
        yield 'oversized' => [str_repeat('x', 32001)];
        yield 'unknown parameter' => [json_encode(['blocks' => [self::NOTE + ['url' => '/']]])];
        yield 'too many components' => [json_encode(['blocks' => array_fill(0, Block::LIMIT + 1, self::NOTE)])];
    }

    #[DataProvider('invalidStreams')]
    public function testNoCommitForInvalidStream(string $raw): void
    {
        $parser = new BlockStream();
        $this->expectException(\Exception::class);
        iterator_to_array($parser->push($raw));
        $parser->finish();
    }

    public function testChartFallsBackToTableWhenValuesAreNotNumeric(): void
    {
        $widget = new Widget('Donut');
        foreach (['0', '-20', 'bez dat', str_repeat('9', 26)] as $value) {
            $context = $widget->getContext(['title' => 'Test', 'label1' => 'A', 'value1' => $value]);
            self::assertSame('Table', $context['kind']);
        }
    }

    public function testRealBundleAndTwigRenderEveryAllowedKindAndEscapeLabels(): void
    {
        $kernel = new FixtureKernel('test', true);
        $kernel->boot();
        try {
            $surface = $kernel->getContainer()->get('test.service_container')->get(Dashboard::class);
            foreach (Block::KINDS as $kind) {
                $screen = $surface->render([Block::from([
                    'kind' => $kind, 'title' => '<i>test</i>', 'items' => [['label' => '<b>test</b>', 'value' => '75']],
                ])]);
                self::assertStringContainsString('&lt;i&gt;test&lt;/i&gt;', $screen['html']);
                self::assertStringNotContainsString('<b>test</b>', $screen['html']);
                self::assertSame($kind, $screen['surface']['createSurface']['components'][1]['component']);
            }
        } finally {
            $kernel->shutdown();
        }
    }

    public function testSchemaHasOneClosedShapePerDataComponent(): void
    {
        $variants = Block::schema(new DataCatalog(['visits']))['properties']['blocks']['items']['anyOf'];
        $kinds = [];
        foreach ($variants as $variant) {
            self::assertFalse($variant['additionalProperties']);
            self::assertSame($variant['required'], array_keys($variant['properties']));
            array_push($kinds, ...$variant['properties']['kind']['enum']);
        }
        self::assertSame([...Block::KINDS, ...array_keys(DataCatalog::OPTIONS)], $kinds);
    }

    public static function invalidBlocks(): iterable
    {
        yield 'unknown source' => [['dataset' => 'private'] + self::GRID];
        yield 'invalid ordering' => [['sort' => 'other'] + self::GRID];
        yield 'oversized page' => [['pageSize' => '500'] + self::GRID];
        yield 'injected records' => [self::GRID + ['items' => []]];
        yield 'missing option' => [array_diff_key(self::GRID, ['pageSize' => 1])];
        yield 'unknown dimension' => [['kind' => 'DataBoard', 'title' => 'Test', 'dataset' => 'cafe', 'group' => 'custom']];
        yield 'progress out of range' => [['kind' => 'Progress', 'title' => 'Test', 'items' => [['label' => 'A', 'value' => '101']]]];
    }

    #[DataProvider('invalidBlocks')]
    public function testRejectsUnknownDataOptions(array $block): void
    {
        $this->expectException(\UnexpectedValueException::class);
        (new DataCatalog(['visits', 'cafe']))->block($block);
    }
}
