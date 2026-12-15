A sensor logs **n** readings in a row. A reading is a **peak** if it is strictly greater than each of its neighbours. The first and last readings have only one neighbour, and a single reading on its own has none, so it is a peak.

Count the peaks.

### Input
The first line contains `n`.
The second line contains `n` integers `a[1] … a[n]`.

### Output
Print the number of peaks.

### Constraints
- `1 ≤ n ≤ 200 000`
- `|a[i]| ≤ 10⁹`
