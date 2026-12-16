import sys


def main():
    read = sys.stdin.buffer.readline
    n, cap = map(int, read().split())
    remaining = {}
    bill = 0
    for _ in range(n):
        day, fare = map(int, read().split())
        available = remaining.get(day, cap)
        charge = min(available, fare)
        remaining[day] = available - charge
        bill += charge
    print(bill)


main()
