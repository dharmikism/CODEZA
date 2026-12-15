A region has **n** towns, numbered `1` to `n`, and a list of **m** cables that could be laid. Cable `i` would connect towns `u` and `v` and costs `c`.

Choose cables so that every town can reach every other town through laid cables, at the minimum total cost. If that is impossible, print `-1`.

### Input
The first line contains `n` and `m`.
Each of the next `m` lines contains three integers `u`, `v`, `c`.

### Output
Print the minimum total cost, or `-1`.

### Constraints
- `1 ≤ n ≤ 100 000`
- `0 ≤ m ≤ 200 000`
- `1 ≤ u, v ≤ n`, `1 ≤ c ≤ 10⁹`
- A cable may connect a town to itself, and the same pair may appear more than once.
