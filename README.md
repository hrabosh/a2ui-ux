# A2UI UX for Symfony

Optional dashboard catalog for [hrabosh/a2ui-bundle](https://github.com/hrabosh/a2ui-bundle). PHP 8.5+, Symfony 7.4 or 8.x, Symfony UX Twig Component 3.x and Stimulus 3. No model or database required. The [studio](https://github.com/hrabosh/a2ui-demo) supplies example data and a chat client.

## Install

Until releases are published, declare both repositories in the consuming project. Commit its lock file.

```sh
composer config repositories.a2ui-core git https://github.com/hrabosh/a2ui-bundle.git
composer config repositories.a2ui-ux git https://github.com/hrabosh/a2ui-ux.git
composer require hrabosh/a2ui-bundle:dev-main hrabosh/a2ui-ux:dev-main
```

Enable the following bundles after FrameworkBundle and TwigBundle in `config/bundles.php`. Keep existing Symfony Flex entries only once.

```php
Symfony\UX\TwigComponent\TwigComponentBundle::class => ['all' => true],
Hrabosh\A2uiBundle\HraboshA2uiBundle::class => ['all' => true],
Hrabosh\A2uiUx\HraboshA2uiUxBundle::class => ['all' => true],
```

Keep your Twig Component recipe. For an application without Flex, the minimal configuration is shown below. The `hrabosh_a2ui_ux` settings are optional. The endpoint must be a same-origin path without a trailing slash. Empty lists allow free-form month and location values.

```yaml
twig_component:
    defaults: {}
    anonymous_template_directory: components

hrabosh_a2ui_ux:
    data_url: /api/a2ui/data
    locations: ['Brno', 'Praha']
    months: ['2026-12']
```

Run `php bin/console assets:install public` on deployment, or copy this package's `public/` to `public/bundles/hrabosha2uiux/`. Load `/bundles/hrabosha2uiux/dashboard.css`. Register the controller once from an ES module with the application's Stimulus instance. For an application without Stimulus, install `@hotwired/stimulus` and start it with `Application.start()`.

```js
import {Controller} from '@hotwired/stimulus';
import {app} from './bootstrap.js'; // export your existing Stimulus application
const {registerDashboard} = await import('/bundles/hrabosha2uiux/controller.js');
registerDashboard(app, Controller);
```

Styles use native CSS nesting and container queries under `.a2ui-ux`. Override `--a2ui-accent` on the parent. UI labels and money formatting currently target Czech and whole CZK.

## Render a dashboard

Inject `Hrabosh\A2uiUx\Dashboard` and `Hrabosh\A2uiUx\DataCatalog`. Static blocks work without providers.

```php
$view = $dashboard->render([
    $catalog->block(['kind' => 'Heading', 'title' => 'Overview', 'items' => []]),
    $catalog->block(['kind' => 'Progress', 'title' => 'Release', 'items' => [
        ['label' => 'Tests', 'value' => '80'],
    ]]),
], 'release');

return new Symfony\Component\HttpFoundation\Response($view['html']);
```

The result also contains `surface`, an A2UI 1.0 document with the custom catalog `urn:hrabosh:a2ui-ux:1`. For an existing A2UI JSON string, render `{{ component('A2uiDashboard', {json: json}) }}`. The wrapper calls the core's validating `a2ui_surface` function. Never insert model-provided HTML. Use a unique surface ID for each dashboard on a page.

| Blocks | Input |
| --- | --- |
| Heading, Metrics, LineChart, Donut, Table, Checklist, Timeline, Note, Form, Accordion, Progress | `kind`, `title`, `items` with up to 10 string pairs `label` and `value`. Only Heading accepts an empty list. Progress expects 0–100 as a string. Form summarizes locally. |
| DataFilters | `dataset`, `location` and `month` (or `all`), `query` (empty for no search) |
| DataMetrics | `dataset` |
| DataTrend | `dataset` and `measure` (count or amount) |
| DataBars | `dataset`, `group` (category, status, location) and `measure` |
| DataBoard | `dataset` and `group` |
| DataGrid | `dataset`, `sort` (newest, oldest, highest, lowest, name) and `pageSize` (5, 10, 25 or 50 as a string) |

Data blocks also require `kind` and `title`. Use `Block::schema($catalog)` for structured output. Only configured datasets are offered. Feed text fragments to `new BlockStream($catalog)` via `push()`, consume every yielded update and call `finish()` before committing a view. Partial items are provisional. The parser accepts up to nine blocks and 32,000 bytes.

## Attach a data source

Register an autoconfigured application service. Authorize the current user, apply tenant scope, and return a bounded snapshot. The application must expose a GET route at `{data_url}/{source}`. Inject `Hrabosh\A2uiBundle\Data\DataSourceRegistry` and resolve `$registry->get($source)`, returning 404 for null. A successful response is `new JsonResponse($provider->read())`. There are no automatic or public data routes in this package.

```php
use Hrabosh\A2uiBundle\Attribute\AsA2uiDataSource;
use Hrabosh\A2uiBundle\Data\DataSourceInterface;

#[AsA2uiDataSource('orders')]
final class Orders implements DataSourceInterface
{
    public function read(): array
    {
        return [
            'name' => 'Orders', 'subject' => 'Product', 'records' => 'Orders',
            'statuses' => ['Paid', 'Pending'], 'statusLabel' => 'Status',
            'rows' => [[
                'id' => 'A-1', 'date' => '2026-12-01', 'subject' => 'Book',
                'category' => 'Print', 'location' => 'Brno', 'status' => 'Paid',
                'amount' => 420, 'detail' => 'Hardcover',
            ]],
        ];
    }
}

$grid = $catalog->block([
    'kind' => 'DataGrid', 'title' => 'Orders', 'dataset' => 'orders',
    'sort' => 'highest', 'pageSize' => '10',
]);
```

Use ISO dates, nonnegative integer amounts in CZK and plain strings for other row fields. The browser receives the complete snapshot, including details. Filtering, sorting, paging and CSV export are local. Never send unauthorized fields or unbounded tables. Within a dashboard, filters are shared by dataset and each grid has its own cursor. Omitted filters receive a default toolbar. For repeated previews of the same public fixtures only, a parent with `data-a2ui-cache` shares responses until that parent is discarded. Do not opt in across users or tenants.

## Tests

```sh
composer install
composer check
node --test tests/*.test.mjs
```

PHP tests boot real Symfony bundles with a synthetic source and validate all 17 components, schema, escaping, stream framing and invalid inputs. Node 22.18+ tests cover filtering, aggregation, sorting, pagination and CSV. The demo runs end-to-end browser tests against its Docker image.
