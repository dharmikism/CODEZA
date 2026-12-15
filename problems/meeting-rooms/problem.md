A team has **n** meetings planned. Meeting `i` occupies the half-open time interval `[s, e)`, so a meeting ending at time 5 and another starting at time 5 can share a room.

What is the minimum number of rooms needed so that no two overlapping meetings share a room?

### Input
The first line contains `n`.
Each of the next `n` lines contains two integers `s` and `e`.

### Output
Print the minimum number of rooms.

### Constraints
- `1 ≤ n ≤ 200 000`
- `0 ≤ s < e ≤ 10^9`
