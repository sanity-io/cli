---
"@sanity/cli": patch
---

The Studio v7 codemod now names the exports that a `vi.mock` or `jest.mock` factory overrides and that v7 moved or removed, and says which entry to mock instead. Before, it reported only that the mocked module path needed checking.
