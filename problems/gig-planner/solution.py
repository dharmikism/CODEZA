import sys
from bisect import bisect_right

def main():
    data = sys.stdin.buffer.read().split()
    n = int(data[0])
    gigs = sorted(zip(map(int, data[2:3 * n + 1:3]), map(int, data[1:3 * n + 1:3]), map(int, data[3:3 * n + 1:3])))
    ends = [g[0] for g in gigs]
    best = [0] * (n + 1)  # best[i]: most pay using only the first i gigs by end time
    for i, (e, s, p) in enumerate(gigs):
        j = bisect_right(ends, s, 0, i)  # gigs that end by s
        take = best[j] + p
        best[i + 1] = take if take > best[i] else best[i]
    print(best[n])

main()
