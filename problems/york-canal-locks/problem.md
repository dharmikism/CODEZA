A canal club near York needs to service `n` locks along a towpath. The locks are numbered in order. The club has `k` crews, all ready to start at the same time.

Give each crew **one consecutive block** of locks or let it sit out. Every lock must belong to exactly one block. A crew services its locks one at a time, so its finishing time is the sum of the service times in its block. Ignore travel time.

What is the earliest time at which **all** the work can be finished?

### Input
The first line contains integers `n` and `k`.
The second line contains `n` integers giving the service times in minutes, in order along the towpath.

### Output
Print the minimum possible finishing time in minutes.

### Constraints
- `1 ≤ k ≤ n ≤ 100 000`
- Each lock takes between `1` and `10⁹` minutes inclusive.

### Example walkthrough
In the first example, give locks 1 and 2 to the first crew, 3 and 4 to the second, and 5 and 6 to the third. They take 11, 7 and 11 minutes. A 10-minute deadline would force locks 1 and 2 into separate blocks. The second crew could finish at most through lock 3, leaving 16 minutes of work for the final crew.
