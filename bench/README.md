# Benchmarks

Reproducible performance harness for this fork. Numbers in the top-level README
were produced with these scripts (5 repeats × 30 iterations, averaged) against a
local single-node Docker stack.

- `benchmark.py` — seeds a 10,000-row Base and measures API-action latency + the
  app container's memory footprint (idle and under query load).
- `compare_bench.py <base_url> <app_container> <label> [email]` — head-to-head on
  the shared core endpoints; run it against this fork and against an upstream
  Docmost build in identical stacks to compare.

They target a local dev stack (app on `localhost:8471`, an admin test user, and
the app container name); adjust the constants at the top for your environment.
