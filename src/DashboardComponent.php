<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

use Symfony\UX\TwigComponent\Attribute\AsTwigComponent;

#[AsTwigComponent('A2uiDashboard', template: '@HraboshA2uiUx/dashboard.html.twig')]
final class DashboardComponent
{
    public string $json;

    public function __construct(private readonly string $dataUrl)
    {
    }

    public function getDataUrl(): string
    {
        return $this->dataUrl;
    }
}
