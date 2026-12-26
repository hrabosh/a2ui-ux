<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx\Examples;

use Hrabosh\A2uiBundle\Attribute\AsA2uiDataSource;
use Hrabosh\A2uiBundle\Data\DataSourceRegistry;
use Hrabosh\A2uiBundle\HraboshA2uiBundle;
use Hrabosh\A2uiUx\Dashboard;
use Hrabosh\A2uiUx\DataCatalog;
use Hrabosh\A2uiUx\HraboshA2uiUxBundle;
use Symfony\Bundle\FrameworkBundle\FrameworkBundle;
use Symfony\Bundle\FrameworkBundle\Kernel\MicroKernelTrait;
use Symfony\Bundle\TwigBundle\TwigBundle;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Bundle\BundleInterface;
use Symfony\Component\HttpKernel\Kernel;
use Symfony\Component\Routing\Loader\Configurator\RoutingConfigurator;
use Symfony\UX\TwigComponent\TwigComponentBundle;
use Twig\Environment;

final class StoreKernel extends Kernel
{
    use MicroKernelTrait;

    public function getProjectDir(): string
    {
        return dirname(__DIR__, 2) . '/var/store';
    }

    /** @return iterable<BundleInterface> */
    public function registerBundles(): iterable
    {
        yield new FrameworkBundle();
        yield new TwigBundle();
        yield new TwigComponentBundle();
        yield new HraboshA2uiBundle();
        yield new HraboshA2uiUxBundle();
    }

    private function configureContainer(ContainerConfigurator $container): void
    {
        $container->extension('framework', ['secret' => 'local-example']);
        $container->extension('twig', ['default_path' => __DIR__, 'strict_variables' => true]);
        $container->extension('twig_component', ['defaults' => [], 'anonymous_template_directory' => 'components']);
        $container->extension('hrabosh_a2ui_ux', ['data_url' => '/data']);
        $container->services()->set(Orders::class)->tag(AsA2uiDataSource::TAG, ['name' => 'orders']);
    }

    private function configureRoutes(RoutingConfigurator $routes): void
    {
        $routes->add('home', '/')->controller('kernel::home')->methods(['GET']);
        $routes->add('orders', '/data/orders')->controller('kernel::orders')->methods(['GET']);
    }

    public function home(DataCatalog $catalog, Dashboard $dashboard, Environment $twig): Response
    {
        $view = $dashboard->render([
            $catalog->block(['kind' => 'Heading', 'title' => 'Store orders', 'items' => []]),
            $catalog->block(['kind' => 'DataMetrics', 'title' => 'Summary', 'dataset' => 'orders']),
            $catalog->block(['kind' => 'DataTrend', 'title' => 'Monthly sales', 'dataset' => 'orders', 'measure' => 'amount']),
            $catalog->block(['kind' => 'DataBars', 'title' => 'Orders by city', 'dataset' => 'orders', 'group' => 'location', 'measure' => 'count']),
            $catalog->block(['kind' => 'DataGrid', 'title' => 'Orders', 'dataset' => 'orders', 'pageSize' => '5', 'sort' => 'newest']),
        ]);

        return new Response($twig->render('store.html.twig', $view));
    }

    public function orders(DataSourceRegistry $sources): JsonResponse
    {
        return new JsonResponse($sources->execute('orders'));
    }
}
