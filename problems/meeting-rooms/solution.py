import sys

def main():
    data = sys.stdin.buffer.read().split()
    n = int(data[0])
    starts = sorted(int(data[1 + 2 * i]) for i in range(n))
    ends = sorted(int(data[2 + 2 * i]) for i in range(n))
    rooms = best = 0
    j = 0
    for s in starts:
        while j < n and ends[j] <= s:
            j += 1
            rooms -= 1
        rooms += 1
        if rooms > best:
            best = rooms
    print(best)

main()
