A sensor log is *calm* over a stretch of consecutive readings if every two neighbouring readings in that stretch differ by at most **d**.

Find the length of the longest calm stretch.

### Input
The first line contains `n` and `d`.
The second line contains `n` integers `a[1..n]`.

### Output
Print the length of the longest contiguous segment in which `|a[i] − a[i−1]| ≤ d` for every pair of neighbours. A single reading is always calm.

### Constraints
- `1 ≤ n ≤ 200 000`
- `0 ≤ d ≤ 10^9`, `|a[i]| ≤ 10^9`
