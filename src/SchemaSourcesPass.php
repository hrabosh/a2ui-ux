<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Hrabosh\A2uiBundle\Attribute\AsA2uiDataSource;
use Hrabosh\A2uiBundle\Data\SchemaSourceInterface;
use Symfony\Component\DependencyInjection\Compiler\CompilerPassInterface;
use Symfony\Component\DependencyInjection\ContainerBuilder;

/** Discover declared service types without starting a session or connecting to a database. */
final class SchemaSourcesPass implements CompilerPassInterface
{
    public function process(ContainerBuilder $container): void
    {
        $names = [];
        foreach ($container->findTaggedServiceIds(AsA2uiDataSource::TAG) as $id => $tags) {
            if (is_a($container->getDefinition($id)->getClass() ?? $id, SchemaSourceInterface::class, true)) {
                foreach ($tags as $tag) {
                    if (is_array($tag) && is_string($tag['name'] ?? null)) {
                        $names[] = $tag['name'];
                    }
                }
            }
        }
        $container->getDefinition(DataCatalog::class)->setArgument(3, $names);
    }
}
