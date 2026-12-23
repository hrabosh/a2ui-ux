<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Tests;

use Hrabosh\A2uiBundle\Attribute\AsA2uiDataSource;
use Hrabosh\A2uiBundle\Data\DataSourceInterface;
use Hrabosh\A2uiBundle\HraboshA2uiBundle;
use Hrabosh\A2uiUx\HraboshA2uiUxBundle;
use Symfony\Bundle\FrameworkBundle\FrameworkBundle;
use Symfony\Bundle\TwigBundle\TwigBundle;
use Symfony\Component\Config\Loader\LoaderInterface;
use Symfony\Component\DependencyInjection\ContainerBuilder;
use Symfony\Component\HttpKernel\Kernel;
use Symfony\UX\TwigComponent\TwigComponentBundle;

final class FixtureKernel extends Kernel
{
    public function registerBundles(): iterable
    {
        yield new FrameworkBundle();
        yield new TwigBundle();
        yield new TwigComponentBundle();
        yield new HraboshA2uiBundle();
        yield new HraboshA2uiUxBundle();
    }

    public function registerContainerConfiguration(LoaderInterface $loader): void
    {
        $loader->load(static function (ContainerBuilder $container): void {
            $container->loadFromExtension('framework', ['test' => true]);
            $container->setAlias('fixture.dashboard', \Hrabosh\A2uiUx\Dashboard::class)->setPublic(true);
            $container->loadFromExtension('twig', ['strict_variables' => true]);
            $container->loadFromExtension('twig_component', ['defaults' => [], 'anonymous_template_directory' => 'components']);
            $container->loadFromExtension('hrabosh_a2ui_ux', [
                'data_url' => '/reports/snapshots', 'locations' => ['London'], 'months' => ['2027-01'],
            ]);
            $container->register('fixture.source', DataSourceInterface::class)->setSynthetic(true)->setPublic(true)
                ->addTag(AsA2uiDataSource::TAG, ['name' => 'reports']);
        });
    }

    public function getProjectDir(): string
    {
        return dirname(__DIR__);
    }
}
