A musician has been offered **n** gigs. Gig `i` runs over the half-open time interval `[s, e)` and pays `p`. A gig ending at time 5 and another starting at time 5 can both be played.

The musician can play only one gig at a time and must play a gig from start to end. What is the most they can earn?

### Input
The first line contains `n`.
Each of the next `n` lines contains three integers `s`, `e`, `p`.

### Output
Print the maximum total pay.

### Constraints
- `1 ≤ n ≤ 200 000`
- `0 ≤ s < e ≤ 10⁹`
- `1 ≤ p ≤ 10⁹`
