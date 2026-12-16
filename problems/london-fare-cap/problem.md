A London travel club is testing a **daily fare cap** on its Tube passes. Each journey has a fare in pence. On each travel day, a passenger pays the sum of that day's fares up to a limit of `c` pence. Every new day has its own cap.

The passenger's journey records arrived out of order. Work out the total bill in pence.

### Input
The first line contains two integers `n` and `c`, the number of journeys and the daily cap.
Each of the next `n` lines contains two integers `day` and `fare`. Records with the same `day` belong to the same travel day.

### Output
Print the total bill as one integer.

### Constraints
- `1 ≤ n ≤ 200 000`
- `1 ≤ c, fare ≤ 100 000`
- `1 ≤ day ≤ 1 000 000`

### Example walkthrough
In the first example, day 1 costs 900 pence before the cap. The passenger pays 800 for that day, 250 for day 2 and 400 for day 3, for a total of 1450 pence.
