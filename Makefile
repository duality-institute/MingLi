.PHONY: help build-db smoke typecheck check web clean

help:
	@echo ""
	@echo "  make build-db    rebuild data/mingli.db from private PDFs"
	@echo "  make smoke       run the checks"
	@echo "  make typecheck   typecheck the sources"
	@echo "  make check       typecheck + smoke"
	@echo "  make web         run the local chart + MingLi chat app"
	@echo "  make clean       remove node_modules"
	@echo ""

build-db:
	@bun run scripts/build-db.ts

smoke:
	@bun run scripts/smoke.ts

typecheck:
	@bun x tsc --noEmit

check: typecheck smoke

web:
	@bun run src/web/server.ts

clean:
	rm -rf node_modules .opencode/node_modules
