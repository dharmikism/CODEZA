import sys

def main():
    data = sys.stdin.read().split()
    t = int(data[0])
    pair = {")": "(", "]": "[", "}": "{"}
    out = []
    for s in data[1:1 + t]:
        stack = []
        ok = True
        for ch in s:
            if ch in "([{":
                stack.append(ch)
            elif not stack or stack.pop() != pair[ch]:
                ok = False
                break
        out.append("YES" if ok and not stack else "NO")
    print("\n".join(out))

main()
