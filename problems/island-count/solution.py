import sys

def main():
    data = sys.stdin.read().split()
    r, c = int(data[0]), int(data[1])
    g = bytearray("".join(data[2:2 + r]), "ascii")
    land = ord("#")
    count = 0
    for start in range(r * c):
        if g[start] != land:
            continue
        count += 1
        g[start] = 0
        stack = [start]
        while stack:
            v = stack.pop()
            y, x = divmod(v, c)
            if x > 0 and g[v - 1] == land:
                g[v - 1] = 0; stack.append(v - 1)
            if x < c - 1 and g[v + 1] == land:
                g[v + 1] = 0; stack.append(v + 1)
            if y > 0 and g[v - c] == land:
                g[v - c] = 0; stack.append(v - c)
            if y < r - 1 and g[v + c] == land:
                g[v + c] = 0; stack.append(v + c)
    print(count)

main()
