A Cardiff choir is choosing a warm-up song for each of the next `w` weeks. Every singer sends one ballot. For each week they can choose song `A`, `B` or `C`, or skip the vote with `-`.

Choose the song with the most votes **in each week**. Break ties alphabetically. If every singer skips a week, leave it as `-`.

### Input
The first line contains two integers `n` and `w`, the number of singers and the number of weeks.
Each of the next `n` lines contains a string of `w` characters from `A`, `B`, `C` and `-`. The first character is the vote for week 1, the second for week 2, and so on.

### Output
Print one string of `w` characters giving the choices in week order.

### Constraints
- `1 ≤ n, w ≤ 10 000`
- `n × w ≤ 200 000`

### Example walkthrough
In the first example, songs B and C each receive two votes in week 1, so B wins the tie. Everyone skips week 3. Only one singer votes in week 4, so their choice B wins.
