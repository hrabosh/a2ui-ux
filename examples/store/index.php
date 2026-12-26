<?php

declare(strict_types=1);

use Hrabosh\A2uiUx\Examples\StoreKernel;
use Symfony\Component\HttpFoundation\Request;

require dirname(__DIR__, 2) . '/vendor/autoload.php';
require __DIR__ . '/Orders.php';
require __DIR__ . '/StoreKernel.php';

$request = Request::createFromGlobals();
if ('cli-server' === PHP_SAPI && preg_match('~^/[a-z]+\.(?:js|css)$~D', $request->getRequestUri())) {
    return false;
}
$kernel = new StoreKernel('dev', true);
$response = $kernel->handle($request);
$response->send();
$kernel->terminate($request, $response);
