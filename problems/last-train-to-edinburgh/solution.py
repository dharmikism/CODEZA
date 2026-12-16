import sys


def main():
    read = sys.stdin.buffer.readline
    n, m, deadline, change = map(int, read().split())
    trains = []
    for _ in range(m):
        u, v, depart, arrive = map(int, read().split())
        trains.append((arrive, depart, u, v))

    # A connecting train always arrives strictly later, so we have seen it already.
    trains.sort(reverse=True)
    latest = [-1] * (n + 1)
    latest[n] = deadline + change
    for arrive, depart, u, v in trains:
        if arrive + change <= latest[v]:
            latest[u] = max(latest[u], depart)
    print(latest[1])


main()
