import sys


def main():
    read = sys.stdin.readline
    n, _ = map(int, read().split())
    ballots = [read().strip() for _ in range(n)]
    choices = []
    for week in zip(*ballots):
        # max keeps the first option on ties.
        best = max("ABC", key=week.count)
        choices.append(best if best in week else "-")
    print("".join(choices))


main()
