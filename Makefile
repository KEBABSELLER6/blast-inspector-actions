.PHONY: format format-check lint test test-bun typecheck verify

format:
	bun run format

format-check:
	bun run format:check

lint:
	bun run lint

test:
	bun run test

test-bun:
	bun run test:bun

typecheck:
	bun run typecheck

verify: format-check lint typecheck test test-bun
