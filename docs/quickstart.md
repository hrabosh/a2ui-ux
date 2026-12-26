# Your first A2UI dashboard

Try the [public playground](https://a2ui-symfony-playground.divinelapwing7.chatgpt.site/#playground) or [watch a 19-second walkthrough](https://a2ui-symfony-playground.divinelapwing7.chatgpt.site/#video). The playground uses fictional orders and works without a model. The walkthrough replays a scripted response in the full Symfony application.

## Run the store example

Use PHP 8.5+ and Composer 2. Run these commands from a new directory.

```sh
git clone https://github.com/hrabosh/a2ui-ux.git
cd a2ui-ux
composer install
php -S 127.0.0.1:8081 -t public examples/store/index.php
```

Open [localhost:8081](http://127.0.0.1:8081/). The store starts with 72 fictional orders. Click **Brno** to filter all panels to 24 orders. Clear the filters, sort by value, then open an order. This example uses the dev dependencies and binds only to localhost. Run `sh tests/store.sh` to smoke-test it independently on port 19813.

![Order dashboard rendered by the local Symfony example](media/store.png)

- [StoreKernel](../examples/store/StoreKernel.php) configures the bundles, defines the blocks and exposes the synthetic dataset.
- [Orders](../examples/store/Orders.php) supplies the JSON snapshot.
- [Twig template](../examples/store/store.html.twig) loads the dashboard runtime as an ES module.

## Add a view to an existing application

Start with PHP 8.5+, Symfony 7.4 or 8.x, Twig and attribute routing. The UX package pulls in the core package. Set up the [optional Flex endpoint](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/workspaces.md) first or register the bundles manually below.

```sh
composer require hrabosh/a2ui-ux:^0.1
```

Check `config/bundles.php` for the following entries after TwigBundle. Keep each entry only once.

```php
Symfony\UX\TwigComponent\TwigComponentBundle::class => ['all' => true],
Hrabosh\A2uiBundle\HraboshA2uiBundle::class => ['all' => true],
Hrabosh\A2uiUx\HraboshA2uiUxBundle::class => ['all' => true],
```

Run `php bin/console assets:install public`. If Twig Component is missing configuration, use the [manual settings](../README.md#install).

Create `src/Controller/ReportController.php`.

```php
<?php

declare(strict_types=1);

namespace App\Controller;

use Hrabosh\A2uiUx\Dashboard;
use Hrabosh\A2uiUx\DataCatalog;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class ReportController extends AbstractController
{
    #[Route('/report', name: 'app_report', methods: ['GET'])]
    public function __invoke(DataCatalog $catalog, Dashboard $dashboard): Response
    {
        $screen = $dashboard->render([
            $catalog->block(['kind' => 'Heading', 'title' => 'Inspection schedule', 'items' => []]),
            $catalog->block(['kind' => 'Progress', 'title' => 'This week', 'items' => [
                ['label' => 'Completed', 'value' => '75'],
            ]]),
        ]);

        return $this->render('report.html.twig', ['view' => $screen['html']]);
    }
}
```

Create `templates/report.html.twig`.

```twig
<!doctype html>
<html lang="en">
<head>
    <title>Inspection schedule</title>
    <link rel="stylesheet" href="/bundles/hrabosha2uiux/dashboard.css">
</head>
<body>
    {{ view|raw }}
</body>
</html>
```

Visit `/report`. You should see a heading and a 75% progress bar. Use `raw` only for the trusted renderer's HTML. Never pass model or user text directly to `raw`.

## Connect real data

1. [Register a scoped DoctrineResource](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/doctrine.md#schema-driven-dashboards) and declare fields and permissions. Review all attributes with the least privileged role.
2. [Configure the runtime and data URL](../README.md#install). Authenticate the metadata and query routes. Query only the authorized tenant scope on each request. The store's anonymous endpoint is for synthetic records only.
3. Replace the static blocks with `$catalog->dashboard('inspection')`. Use the exact registered name. Save view definitions and restore them with the current permissions.
4. For model integration, use `Block::schema($catalog)` as the structured output schema. Validate the returned array with `$catalog->restore($output['blocks'])`. Keep API keys on the server and send only opted-in metadata. Check the [AI and budget guide](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/private-views.md).

## Troubleshooting

If you see only the headings, check the browser network panel for missing CSS or ES modules, then check the data URL. If Composer refuses the install, verify the CLI with `php -v` and `composer check-platform-reqs` after installation. Please [report issues](https://github.com/hrabosh/a2ui-ux/issues/new) with PHP and Symfony versions, a minimal synthetic example and the expected output.
