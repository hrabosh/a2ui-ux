<?php

declare(strict_types=1);

namespace Hrabosh\A2uiUx;

/** Frame complete objects in {"blocks":[...]} across arbitrary token boundaries. */
final class BlockStream
{
    public function __construct(private readonly DataCatalog $catalog = new DataCatalog())
    {
    }

    private string $raw = '';
    private int $depth = 0;
    private bool $quoted = false;
    private bool $escaped = false;
    private int $start = 0;
    /** @var list<Block> */
    private array $seen = [];

    /** @return \Generator<int, array{block: Block, complete: bool}> */
    public function push(string $fragment): \Generator
    {
        $offset = strlen($this->raw);
        $this->raw .= $fragment;
        $length = strlen($this->raw);
        if ($length > 32000) {
            throw new \LengthException('Too much output.');
        }
        for ($i = $offset; $i < $length; ++$i) {
            $c = $this->raw[$i];
            if ($this->quoted) {
                if ($this->escaped) {
                    $this->escaped = false;
                } elseif ('\\' === $c) {
                    $this->escaped = true;
                } elseif ('"' === $c) {
                    $this->quoted = false;
                }
                continue;
            }

            if ('"' === $c) {
                $this->quoted = true;
            } elseif ('{' === $c || '[' === $c) {
                if (3 === ++$this->depth && '{' === $c) {
                    $this->start = $i;
                }
            } elseif ('}' === $c || ']' === $c) {
                // A finished item can be previewed even if the remaining items have not arrived.
                // Only expose it when the prefix is already a valid block after closing its array.
                if (5 === $this->depth && '}' === $c && count($this->seen) < Block::LIMIT) {
                    $prefix = substr($this->raw, $this->start, $i - $this->start + 1);
                    try {
                        $candidate = $this->catalog->block(json_decode($prefix . ']}', true, 8, JSON_THROW_ON_ERROR));
                        yield ['block' => $candidate, 'complete' => false];
                    } catch (\JsonException | \UnexpectedValueException) {
                        // Different property order. Wait for the complete object.
                    }
                }
                if (3 === $this->depth-- && '}' === $c) {
                    if (count($this->seen) >= Block::LIMIT) {
                        throw new \LengthException('Too many blocks.');
                    }
                    $part = substr($this->raw, $this->start, $i - $this->start + 1);
                    $block = $this->catalog->block(json_decode($part, true, 8, JSON_THROW_ON_ERROR));
                    $this->seen[] = $block;
                    yield ['block' => $block, 'complete' => true];
                }
            }
        }
    }

    public function finish(): void
    {
        $document = json_decode($this->raw, true, 10, JSON_THROW_ON_ERROR);
        if (!is_array($document) || ['blocks'] !== array_keys($document) || [] === $this->seen
            || !is_array($document['blocks']) || !array_is_list($document['blocks'])
            || array_map($this->catalog->block(...), $document['blocks']) != $this->seen) {
            throw new \UnexpectedValueException('Incomplete response.');
        }
    }
}
