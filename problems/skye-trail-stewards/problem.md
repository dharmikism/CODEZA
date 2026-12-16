A walking festival on the Isle of Skye uses `n` junctions connected by `n - 1` trails. There is exactly one simple path between any two junctions.

The organisers want to station stewards at a set of junctions. **Every trail needs a steward at one or both ends.** A steward covers all trails meeting at their junction. The cost depends on the junction, and some volunteers work for free.

Find the minimum total cost and the number of different sets of junctions that achieve it. Two sets are different if a junction is staffed in only one of them. You may staff a junction even if all its trails are already covered.

### Input
The first line contains the integer `n`.
The second line contains `n` integers giving the costs of staffing junctions 1 through `n` in order.
Each of the next `n - 1` lines contains two integers `u v` giving the ends of a trail.

### Output
Print two integers separated by a space. Print the exact minimum cost first, then the number of minimum-cost sets modulo `1 000 000 007`.

### Constraints
- `1 ≤ n ≤ 100 000`
- Each cost is between `0` and `10⁹` inclusive.
- `1 ≤ u, v ≤ n` and `u ≠ v`

### Example walkthrough
In the first example, staffing junction 2 alone costs 3 and covers both trails. Staffing junctions 1 and 3 together also costs 3. These are the only two cheapest sets.
