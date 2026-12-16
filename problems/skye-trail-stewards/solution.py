import sys

MOD = 1_000_000_007


def main():
    read = sys.stdin.buffer.readline
    n = int(read())
    staffed = list(map(int, read().split()))
    empty = [0] * n
    staffed_ways = [1] * n
    empty_ways = [1] * n
    graph = [[] for _ in range(n)]
    for _ in range(n - 1):
        u, v = map(int, read().split())
        graph[u - 1].append(v - 1)
        graph[v - 1].append(u - 1)

    # Use an explicit traversal order so even a long path fits the stack.
    parent = [-1] * n
    order = [0]
    for u in order:
        for v in graph[u]:
            if v != parent[u]:
                parent[v] = u
                order.append(v)

    def cheapest(u):
        if staffed[u] < empty[u]:
            return staffed[u], staffed_ways[u]
        if staffed[u] > empty[u]:
            return empty[u], empty_ways[u]
        return staffed[u], (staffed_ways[u] + empty_ways[u]) % MOD

    for u in reversed(order[1:]):
        p = parent[u]
        # An empty parent forces this child to be staffed.
        empty[p] += staffed[u]
        empty_ways[p] = empty_ways[p] * staffed_ways[u] % MOD
        cost, ways = cheapest(u)
        staffed[p] += cost
        staffed_ways[p] = staffed_ways[p] * ways % MOD
    print(*cheapest(0))


main()
