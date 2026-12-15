import sys

def main():
    data = sys.stdin.buffer.read().split()
    n, m = int(data[0]), int(data[1])
    us = data[2::3]
    vs = data[3::3]
    cs = list(map(int, data[4::3]))
    order = sorted(range(m), key=cs.__getitem__)
    parent = list(range(n + 1))

    def find(x):
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:
            parent[x], x = root, parent[x]
        return root

    total = 0
    joined = 0
    for i in order:
        a = find(int(us[i]))
        b = find(int(vs[i]))
        if a != b:
            parent[a] = b
            total += cs[i]
            joined += 1
            if joined == n - 1:
                break
    print(total if joined == n - 1 else -1)

main()
