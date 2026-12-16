A stretch of the Cornwall coast path has **n** sections in a row. Each section takes a fixed number of minutes to walk. Some sections pass a viewpoint over the sea.

You can start at the beginning of any section and walk forward through one or more consecutive sections. You must finish at the end of a section. How many walks take **at most** `b` minutes and pass **at least one** viewpoint?

Two walks are different if they start or finish on different sections. A walk with several viewpoints counts only once.

### Input
The first line contains integers `n` and `b`.
The second line contains `n` integers giving the walking times in order.
The third line is a string of `n` characters. Character `i` is `1` if section `i` passes a viewpoint and `0` otherwise.

### Output
Print the number of qualifying walks.

### Constraints
- `1 ≤ n ≤ 200 000`
- `1 ≤ b ≤ 10⁹`
- Each section takes between `1` and `1000` minutes inclusive.

### Example walkthrough
In the first example, sections 2 and 5 have viewpoints. The walks from section 1 to 2, 1 to 3, 2 to 2, 2 to 3, 4 to 5 and 5 to 5 all fit the six-minute limit.
