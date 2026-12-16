import sys


def main():
    read = sys.stdin.readline
    n, budget = map(int, read().split())
    times = list(map(int, read().split()))
    views = read().strip()
    left = elapsed = count = 0
    last_view = -1
    for right in range(n):
        elapsed += times[right]
        if views[right] == "1":
            last_view = right
        while elapsed > budget:
            elapsed -= times[left]
            left += 1
        # For this end, every start in [left, last_view] works.
        count += max(0, last_view - left + 1)
    print(count)


main()
