You are at station 1 in London. Your ticket lets you combine any of the listed train journeys to reach station `n` in Edinburgh by minute `d`. The timetable gives departure and arrival times in minutes from the same starting point, even for overnight trains.

Every train runs once, in the listed direction. You can wait as long as you like at a station. To change trains, you need at least `k` minutes between arrival and the next departure. You need no extra time before the first train or after reaching Edinburgh.

What is the **latest time you can depart** from station 1 and still reach Edinburgh on time?

### Input
The first line contains four integers `n m d k`, the station count, train count, arrival deadline and minimum change time.
Each of the next `m` lines contains `u v s e`. The train leaves station `u` at minute `s` and arrives at station `v` at minute `e`. The lines may be in any order.

### Output
Print the latest possible first departure time, or `-1` if no journey works.

### Constraints
- `2 ≤ n ≤ 100 000`
- `0 ≤ m ≤ 200 000`
- `1 ≤ d ≤ 10⁹` and `0 ≤ k ≤ 10⁹`
- `1 ≤ u, v ≤ n` and `u ≠ v`
- `0 ≤ s < e ≤ 10⁹`

### Example walkthrough
In the first example, leaving at minute 8 gives exactly two minutes to change at station 2. The train leaving at minute 11 gives only one minute to change at station 3, and the direct train arrives after the deadline.
