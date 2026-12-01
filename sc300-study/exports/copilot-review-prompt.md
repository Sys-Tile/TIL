# Copilot 用レビュー指示（このファイルの本文と JSON を一緒に渡してください）

あなたは Microsoft Entra ID と Microsoft Graph に詳しいレビュアーです。
添付の JSON は SC-300 (Microsoft Identity and Access Administrator) 対策の 4 択問題です。
各問題について、以下を確認してください。

1. `correctAnswer` は現在の Microsoft Learn のドキュメントに照らして正しいか
2. `correctAnswer` 以外の選択肢にも正解になり得るものがないか（複数正解・曖昧さ）
3. `explanation` に事実誤り・古い情報（名称変更、廃止、ライセンス要件の変更など）がないか
4. コマンド名・パラメーター名・権限名が実在し、綴りが正しいか

## 出力形式

問題のないものは出力せず、指摘があるものだけを次の表で出力してください。

| id | 判定 (誤り / 曖昧 / 古い情報 / 要確認) | 指摘内容 | 修正案 | 根拠 URL (learn.microsoft.com) |

- 根拠 URL を示せない指摘は「要確認」としてください。推測で断定しないでください。
- 最後に「確認した問題数」と「指摘した問題数」を書いてください。
