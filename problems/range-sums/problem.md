You are given an array of **n** integers and **q** questions. Each question asks for the sum of the elements from position `l` to position `r` (inclusive, 1-indexed).

### Input
The first line contains `n` and `q`.
The second line contains `n` integers `a[1..n]`.
Each of the next `q` lines contains two integers `l` and `r`.

### Output
For each question, print the sum `a[l] + … + a[r]` on its own line.

### Constraints
- `1 ≤ n, q ≤ 200 000`
- `|a[i]| ≤ 10^9`
- `1 ≤ l ≤ r ≤ n`
