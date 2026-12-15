A vending machine accepts **n** kinds of coins, each available in unlimited supply. In how many different ways can you pay exactly **amount**?

Two ways are the same if they use the same number of each coin kind (order does not matter). Print the answer modulo `1 000 000 007`.

### Input
The first line contains `n` and `amount`.
The second line contains `n` distinct positive integers: the coin values.

### Output
Print the number of ways modulo `10^9 + 7`.

### Constraints
- `1 ≤ n ≤ 50`
- `1 ≤ amount ≤ 20 000`
- `1 ≤ coin ≤ 20 000`
