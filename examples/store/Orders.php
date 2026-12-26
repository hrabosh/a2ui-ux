<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Examples;

use Hrabosh\A2uiBundle\Data\DataSourceInterface;

final class Orders implements DataSourceInterface
{
    public function read(): array
    {
        $rows = [];
        for ($i = 0; $i < 72; ++$i) {
            $rows[] = [
                'id' => sprintf('DEMO-%03d', $i + 1),
                'date' => sprintf('2026-%02d-%02d', 7 + intdiv($i, 12), 1 + $i % 12),
                'category' => ['Cycling', 'Running'][$i % 2],
                'subject' => ['Helmet', 'Shoes'][$i % 2],
                'amount' => 100 + $i * 3,
                'location' => ['Brno', 'Prague', 'Pilsen'][$i % 3],
                'status' => 0 === $i % 5 ? 'Pending' : 'Delivered',
                'detail' => 'Synthetic example',
            ];
        }

        return [
            'name' => 'Orders', 'subject' => 'Product', 'records' => 'Orders',
            'statuses' => ['Delivered', 'Pending'], 'rows' => $rows,
        ];
    }
}
