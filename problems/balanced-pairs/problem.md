Two signal readings are *balanced* when they add up exactly to the target value **k**.

Given **n** readings, count how many pairs of positions `i < j` have `a[i] + a[j] = k`.

### Input
The first line contains `n` and `k`.
The second line contains `n` integers `a[1..n]`.

### Output
Print a single integer: the number of balanced pairs.

### Constraints
- `1 ≤ n ≤ 200 000`
- `|a[i]| ≤ 10^9`, `|k| ≤ 2·10^9`
