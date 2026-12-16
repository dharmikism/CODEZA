import sys


def main():
    read = sys.stdin.buffer.readline
    n, capacity = map(int, read().split())
    bikes = sorted(map(int, read().split()))
    left, right = 0, n - 1
    trips = 0
    while left <= right:
        # If the heaviest bike cannot share with the lightest, it must go alone.
        if left < right and bikes[left] + bikes[right] <= capacity:
            left += 1
        right -= 1
        trips += 1
    print(trips)


main()
