# キリ式の独立した予備実行

GitHub が予定どおり起動しない日だけ、Cloudflare Workers Free から
日本時間 16:42（火〜土）に GitHub のスキャンを依頼する予備設定。
このリポジトリに置くだけでは有効にならない。

- 本番で有効にする前に Workers Free を確認。有料オプション・公開 URL・プレビュー URL は使わない。
- GitHub の fine-grained token はこのリポジトリのみ、Actions の Read and write のみ、期限付き。
  Worker の暗号化されたシークレット `GITHUB_ACTIONS_TOKEN` に登録し、コードやチャットに書かない。
- この Worker から送るのは公開リポジトリのワークフロー起動指示だけ。筋トレ用の Worker・トークンは使わない。
- 最新の取引日が保存済み、または実行中なら起動しない。直前に別の実行が開始されても、GitHub 側でも再確認する。
- 自動化を止めるには Worker の Cron Trigger を削除し、不要な GitHub トークンを失効させる。
