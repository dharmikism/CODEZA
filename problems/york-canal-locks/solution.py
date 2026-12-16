import sys


def main():
    read = sys.stdin.buffer.readline
    _, crews = map(int, read().split())
    times = list(map(int, read().split()))

    def fits(limit):
        used, current = 1, 0
        for duration in times:
            if current + duration > limit:
                used += 1
                if used > crews:
                    return False
                current = 0
            current += duration
        return True

    low, high = max(times), sum(times)
    while low < high:
        middle = (low + high) // 2
        if fits(middle):
            high = middle
        else:
            low = middle + 1
    print(low)


main()
