# 実装計画: angular-env の Angular 22 の TypeScript の範囲と、rxjs-interop の安定版の版を直す（#41）

## 目的

PR #30 で版の表を直したとき、Angular 22 の TypeScript を `>=5.9.0 <6.1.0` とした（実際は `>=6.0 <6.1`）。
また「安定版から使う」という表の決まりに対し、`takeUntilDestroyed()`（安定は 19.0）と `toSignal()`/`toObservable()`（安定は 20.0）を
開発者プレビューの 16.0 に置いた。

## 方針

1. `NODE_BY_ANGULAR[22].typescript` を `>=6.0.0 <6.1.0`（npm の `@angular/compiler-cli` 22.0〜22.3 の peerDependencies）。
2. `FEATURES`: `takeUntilDestroyed` を 19.0、`rxjsInterop` を 20.0。`angular-implementation-guide.md` の表も同じ行に分けて直す。
3. テスト: Angular 22 の例は TypeScript 6.0 で「合う」、5.9 で「合わない（警告）」。17.3 では `takeUntilDestroyed` を勧めない。
   19.x では `takeUntilDestroyed` は使え `rxjsInterop` はまだ、20 で両方。

## 確かめ方

`bun test plugins/angular/tests/`、`bun run typecheck`、`biome check --error-on-warnings plugins/angular`。
