# A2UI UX for Symfony

Turn a Symfony data source into a dashboard with linked filters, charts and paginated tables. Start with a PHP definition or let a model choose among the widgets your application exposes.

[**Try the playground**](https://hrabosh.github.io/a2ui-website/#playground) · [Component catalog](https://hrabosh.github.io/a2ui-website/components.html) · [Quickstart](https://hrabosh.github.io/a2ui-website/quickstart.html) · [Documentation](https://hrabosh.github.io/a2ui-website/core.html) · [Watch 19 seconds](https://hrabosh.github.io/a2ui-website/#video) · [Core bundle](https://github.com/hrabosh/a2ui-bundle)

[![CI](https://github.com/hrabosh/a2ui-ux/actions/workflows/ci.yml/badge.svg)](https://github.com/hrabosh/a2ui-ux/actions/workflows/ci.yml) [![Packagist](https://img.shields.io/packagist/v/hrabosh/a2ui-ux)](https://packagist.org/packages/hrabosh/a2ui-ux)

[![Store orders with linked charts, filters and a paginated table](docs/media/store.png)](https://hrabosh.github.io/a2ui-website/#playground)

**PHP 8.5+ · Symfony 7.4 or 8.x · Twig Component 3.x · MIT**

[Run the Symfony store](docs/quickstart.md#run-the-store-example) with 72 sample orders. Click a city and watch every panel update. The included browser-only example also runs from the repository root with `php -S 127.0.0.1:8081` at [/playground/index.html](http://127.0.0.1:8081/playground/index.html). Neither example requires an API key.

## Install

[Install both bundles with our Symfony Flex recipes](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/workspaces.md). The recipes register the bundles and add initial configuration. The following manual steps are also supported.

Both [core](https://packagist.org/packages/hrabosh/a2ui-bundle) and [UX](https://packagist.org/packages/hrabosh/a2ui-ux) are available on Packagist. Require the 0.1 releases and commit your application's lock file.

```sh
composer require hrabosh/a2ui-bundle:^0.1 hrabosh/a2ui-ux:^0.1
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

Styles use native CSS nesting and container queries under `.a2ui-ux`. Override `--a2ui-accent` on the parent. Set the HTML language for UI controls and formatting. The original Data widgets use CZK. Schema widgets use each field’s currency and precision.

## Generate a dashboard from your own schema

Register a [DoctrineResource](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/doctrine.md#schema-driven-dashboards) or implement `SchemaSourceInterface` for your own query service. Tag the service with `#[AsA2uiDataSource('assets')]`. The compiler discovers the declared service type without executing queries. Keep the two endpoint methods below private to authenticated users.

```php
// Inject DataCatalog and Dashboard. No model or order-specific field names needed.
$blocks = $catalog->dashboard('assets', 'en');
$screen = $dashboard->render($blocks);
```

| Widget | How the schema configures it |
| --- | --- |
| SchemaFilters | Searchable fields enable search. Filterable fields supply text equality, boolean choices or numeric and date bounds. |
| SchemaMetrics | Count and every authorized aggregate across all matching rows. |
| SchemaBars | Appears for groupable fields. Choose a group and count or a declared measure such as `avg_power`. Click filterable categories to narrow the results. Bars show magnitude, labels retain the sign. |
| SchemaGrid | Columns from the authorized schema, sortable headers, server paging and saved cursors. The first sortable field is the default. |

GET `/api/a2ui/data/assets` returns `{"schema":{...}}` without rows. POST to the same URL with `X-A2UI: 1` and JSON uses the Doctrine query contract. Use `DataSourceRegistry::execute` for both, with a second argument only on POST. Apply tenant and field authorization to each request. Schema fields use scalar Doctrine types and simple ASCII property names. Return display-ready labels, currency codes for major units, or literal unit suffixes. Date bounds cover whole calendar days. Use `en` or `cs` for automatic UI labels. Number and date formatting uses the document language.

Use `Block::schema($catalog)` for a strict model response. Each source gets independent closed variants from `aiSchema()`. Pass only model-visible metadata, never a human's rows or filter state. All blocks are checked again on restore. Sort, group and measure choices must still be allowed. The four schema widgets coexist with the original order-shaped widgets below. The static playground illustrates the original widgets.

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

## Server-side data

For large datasets, implement the optional [Doctrine query contract](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/doctrine.md). Keep this catalog's order-style projection. GET returns the labels and statuses above plus `total`, `schema` from the provider and `facets` with arrays for `location`, `category` and `month`. Omit `rows`. Authorize metadata and every POST at the same path. Use the same user and tenant scope for both. The client sends JSON with `X-A2UI: 1`. Parse and validate input before querying.

```json
{"filters":{"location":"Brno"},"query":"","page":2,"size":10,"sort":"date","direction":"desc","groups":["month","category"]}
```

All grid columns should be sortable. Allow equality and grouping on all facets and status, and sum, average and maximum on amount. Return the keys documented by DoctrineSource. The browser requests filtered totals separately from grid pages and loads three cards per board lane. CSV explicitly fetches all filtered pages, capped at 10,000 rows. Snapshot mode still works with the original GET-only endpoint.

## Saved views, targeted edits and languages

Persist the versioned block definitions in your application. Call `$catalog->restore($decodedBlocks)` before rendering again. The browser helper `viewState(root)` from `explorer.js` returns the filters and grid cursors. To restore them, set `root.a2uiState` before Stimulus connects. Avoid storing secrets in titles, filters or static blocks. Never trust HTML from persistent storage.

For a targeted model call, use `Block::schema($catalog, single: true)`. Finish the stream and verify exactly one block before calling `$dashboard->replace($blocks, $index, $replacement, $surfaceId)`. The result contains the new blocks and an A2UI updateComponents patch. Render the new blocks and pass the server-rendered HTML to `patchComponent(root, html, index)`. It replaces just the specified slot. Keep other blocks in the original order. Replacing a shared filter intentionally refreshes its dataset.

Set `<html lang="en">` or `<html lang="cs">` before loading the modules. Browser controls and formatting follow the document language. Supply translated titles and dataset labels in the host app. The GET request carries the selected language. Data values retain their original meaning and currency.

## Tests

```sh
composer install
composer check
node --test tests/*.test.mjs
```

PHP tests boot real Symfony bundles with a synthetic source and validate the original 17 components and four schema widgets, schema, escaping, stream framing and invalid inputs. Node 22.18+ tests cover filtering, aggregation, sorting, pagination and CSV. The demo runs end-to-end browser tests against its Docker image.

## Private view libraries

For a server-backed library, use the [bundle storage adapters](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/private-views.md). Validate incoming content with `ViewDocument::from($input, $catalog)`, persist `encode()`, and run `ViewDocument::decode($definition, $catalog)` before rendering each revision. The document includes only validated blocks and supported grid and filter preferences. The host must authorize the actual sources, fields and view actions.

Import `viewClient` from `views.js` and supply a same-origin path and CSRF token. The host implements GET collection, GET /{id}?revision=N, POST collection, PUT and DELETE /{id}. Writes carry `expectedRevision` and `X-CSRF-Token`. Handle HTTP 409 by asking the user to reload. Return freshly rendered HTML only from your trusted server.

Set `parameters: true` in the metadata response for sources supporting `date` ranges and `assigned` and `location` filters. Date presets are inclusive and use server-resolved values. The client hides absent amount columns and uses counts for charts when monetary values are unavailable. Authorization is enforced on the server for every query and export.

## Shared dashboards

The same-origin view client supports private, team and organization libraries. Only the server determines the current membership and permissions. Return metadata including `audience`, `owner`, `canEdit` and `membersCanEdit`. The private API remains compatible.

```js
const client = viewClient('/api/library', csrf);
const publication = await client.share('Inspections', blocks, dashboardRoot, 'team', false);
const latest = await client.load(publication.id, null, publication.audience);
const editable = await client.access(latest, true);
await client.remove(editable);
```

`share` creates a separate copy. `access` changes editing rights on the stored head via PATCH. Pass the latest metadata to `save` or `remove` to enforce optimistic locking. Refresh after permission changes. The request sends only an audience selector, the document or change and its expected revision. Recheck access for all actions in the application using [ViewWorkspace](https://github.com/hrabosh/a2ui-bundle/blob/main/docs/workspaces.md). Never use a saved layout to grant access to data.

When a data query returns a Symfony debug token the dashboard emits `a2ui:query-profile` with `detail.token`. Development hosts can link to the request's A2UI panel.
