---
'@sanity/cli': patch
'@sanity/cli-build': patch
---

`sanity manifest extract`, `sanity schema deploy` and `sanity deploy` now keep the `integer()`, `unique()`, `email()` and `reference()` validation rules in your schema, which were previously dropped without a warning. After you upgrade and redeploy a schema, tools that validate against the stored schema may report values that break these rules, as Studio already does. Publishing through the Sanity MCP server can reject those documents.
