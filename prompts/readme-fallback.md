# Prompt 3 – README fallback (GitHub scanner)

Used only for repos with no manifest file. Output: array of `{ name, quote }`.
A skill from this path counts as "proven" only when it has a supporting quote.

```
From this README, list technologies the project actually uses.
Only include a technology if the README shows it is used (setup steps, stack list, code).
For each, quote the supporting line. Canonical names only.
README:
{{readme}}
```
