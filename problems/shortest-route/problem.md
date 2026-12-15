A courier starts at junction `1` and must reach junction `n`. There are **m** two-way roads; road `i` connects junctions `u` and `v` and takes `w` minutes to travel.

Find the minimum total travel time, or `-1` if junction `n` cannot be reached.

### Input
The first line contains `n` and `m`.
Each of the next `m` lines contains three integers `u`, `v`, `w`.

### Output
Print the minimum travel time from junction `1` to junction `n`, or `-1`.

### Constraints
- `2 ≤ n ≤ 100 000`
- `0 ≤ m ≤ 200 000`
- `1 ≤ u, v ≤ n`, `1 ≤ w ≤ 10^9`
- There may be several roads between the same junctions, and roads from a junction to itself.
