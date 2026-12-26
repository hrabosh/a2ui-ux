<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Hrabosh\A2uiBundle\Attribute\AsA2uiComponent;
use Hrabosh\A2uiBundle\Data\DataSourceRegistry;
use Symfony\Component\Config\Definition\Configurator\DefinitionConfigurator;
use Symfony\Component\DependencyInjection\ContainerBuilder;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

use function Symfony\Component\DependencyInjection\Loader\Configurator\service;

use Symfony\Component\HttpKernel\Bundle\AbstractBundle;

final class HraboshA2uiUxBundle extends AbstractBundle
{
    public function build(ContainerBuilder $container): void
    {
        parent::build($container);
        $container->addCompilerPass(new SchemaSourcesPass());
    }

    #[\Override]
    public function configure(DefinitionConfigurator $definition): void
    {
        $definition->rootNode()
            ->children()
                ->stringNode('data_url')->defaultValue('/api/a2ui/data')->cannotBeEmpty()->end()
                ->arrayNode('locations')->stringPrototype()->cannotBeEmpty()->end()->end()
                ->arrayNode('months')->stringPrototype()->cannotBeEmpty()->end()->end()
            ->end();
    }

    /** @param array<string, mixed> $config */
    #[\Override]
    public function loadExtension(array $config, ContainerConfigurator $container, ContainerBuilder $builder): void
    {
        $url = $config['data_url'];
        if (!is_string($url) || !preg_match('~\A/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\z~', $url)) {
            throw new \LogicException('Configure a same-origin data_url without a trailing slash.');
        }
        $services = $container->services();
        $services->set(Dashboard::class)->autowire();
        $services->set(DashboardComponent::class)->autoconfigure()->args([$url]);
        $services->set(DataCatalog::class)
            ->factory([DataCatalog::class, 'fromRegistry'])
            ->args([service(DataSourceRegistry::class), $config['locations'], $config['months']]);

        foreach (Block::kinds() as $kind) {
            $services->set('hrabosh_a2ui_ux.widget.' . $kind, Widget::class)
                ->args([$kind, service(DataCatalog::class)])
                ->tag(AsA2uiComponent::TAG, [
                    'name' => $kind, 'catalog' => Dashboard::CATALOG,
                    'template' => '@HraboshA2uiUx/widget.html.twig',
                ]);
        }
    }
}
