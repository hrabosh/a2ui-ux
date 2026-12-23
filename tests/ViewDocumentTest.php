<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Tests;

use Hrabosh\A2uiUx\DataCatalog;
use Hrabosh\A2uiUx\ViewDocument;
use PHPUnit\Framework\TestCase;

final class ViewDocumentTest extends TestCase
{
    public function testRoundTripDropsUnrecognizedStateAndRevalidatesSources(): void
    {
        $catalog = new DataCatalog(['orders']);
        $view = ViewDocument::from([
            'version' => 1,
            'blocks' => [['kind' => 'DataGrid', 'title' => 'Grid', 'dataset' => 'orders', 'sort' => 'newest', 'pageSize' => '10']],
            'html' => 'discard',
            'state' => [
                'filters' => ['orders' => ['period' => 'last30', 'assigned' => '@currentUser'], 'unknown' => ['status' => 'discard']],
                'grids' => [['key' => 'date', 'asc' => false, 'page' => 3, 'size' => 25, 'rows' => 'discard']],
            ],
        ], $catalog);
        self::assertStringNotContainsString('discard', $view->encode());
        self::assertEquals($view, ViewDocument::decode($view->encode(), $catalog));
        $this->expectException(\UnexpectedValueException::class);
        ViewDocument::decode($view->encode(), new DataCatalog());
    }
}
