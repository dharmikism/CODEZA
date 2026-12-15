"""Codeza judge harness.

Reads one JSON job from stdin:
  {
    "code": "...",                     # user's Python source
    "timeLimitMs": 2000,               # CPU time limit per test
    "memoryLimitMb": 256,              # address-space limit per test
    "stopOnFirstFailure": true,
    "returnOutput": false,             # include stdout/stderr per test (samples only)
    "tests": [{"id": "t1", "input": "...", "expected": "..."}]
  }

Writes one JSON result to stdout:
  {
    "compileError": null | "message",
    "tests": [{"id", "verdict", "cpuMs", "wallMs", "memKb", "stdout"?, "stderr"?, "message"?}]
  }

Verdicts per test: ACCEPTED, WRONG_ANSWER, TIME_LIMIT, MEMORY_LIMIT, RUNTIME_ERROR.
Tests after the first failure are omitted when stopOnFirstFailure is set.
"""

import ctypes
import json
import os
import resource
import signal
import subprocess
import sys
import threading
import time

WORK = "/work"
SOLUTION = os.path.join(WORK, "solution.py")
OUTPUT_CAP = 8 * 1024 * 1024  # bytes of stdout kept per test
STDERR_CAP = 64 * 1024
RETURN_CAP = 4 * 1024  # bytes of stdout/stderr echoed back to the client


def tokens(s: str):
    return s.split()


def make_limits(time_limit_ms: int, memory_limit_mb: int):
    cpu_sec = max(1, (time_limit_ms + 999) // 1000 + 1)
    mem_bytes = memory_limit_mb * 1024 * 1024

    def apply():
        os.setsid()
        resource.setrlimit(resource.RLIMIT_CPU, (cpu_sec, cpu_sec + 1))
        resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
        resource.setrlimit(resource.RLIMIT_FSIZE, (16 * 1024 * 1024, 16 * 1024 * 1024))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))

    return apply


def read_capped(stream, buf: list, cap: int, overflow: list, on_overflow=None):
    total = 0
    while True:
        chunk = stream.read(65536)
        if not chunk:
            break
        if total < cap:
            buf.append(chunk[: cap - total])
        total += len(chunk)
        if total > cap and not overflow[0]:
            overflow[0] = True
            if on_overflow:
                on_overflow()
    stream.close()


def kill_strays():
    """Kill every process in the container except this harness, then reap them.

    The harness is PID 1 of its own PID namespace, so anything else is left over from the
    submission: background children, or processes that escaped the group with setsid().
    Left alone they would hold the output pipes open and use up the pid limit for later tests.
    """
    me = os.getpid()
    for _ in range(100):
        others = [int(p) for p in os.listdir("/proc") if p.isdigit() and int(p) != me]
        for pid in others:
            try:
                os.kill(pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass
        while True:  # reap zombies re-parented to us
            try:
                pid, _ = os.waitpid(-1, os.WNOHANG)
            except ChildProcessError:
                break
            if pid == 0:
                break
        if not others:
            return
        time.sleep(0.005)


def run_test(test, time_limit_ms, memory_limit_mb):
    proc = subprocess.Popen(
        [sys.executable, "-I", "-B", SOLUTION],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        cwd=WORK,
        preexec_fn=make_limits(time_limit_ms, memory_limit_mb),
        env={"PYTHONIOENCODING": "utf-8", "PYTHONHASHSEED": "0", "PATH": "/usr/local/bin:/usr/bin:/bin"},
    )

    def kill_group():
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass

    out_buf, err_buf = [], []
    out_over, err_over = [False], [False]
    data = test["input"].encode("utf-8")

    def feed():
        try:
            proc.stdin.write(data)
            proc.stdin.close()
        except (BrokenPipeError, OSError):
            pass

    threads = [
        threading.Thread(target=feed, daemon=True),
        threading.Thread(target=read_capped, args=(proc.stdout, out_buf, OUTPUT_CAP, out_over, kill_group), daemon=True),
        threading.Thread(target=read_capped, args=(proc.stderr, err_buf, STDERR_CAP, err_over), daemon=True),
    ]
    for t in threads:
        t.start()

    # Wall-clock guard: generous (sleeping or blocked programs don't burn CPU).
    wall_limit = time_limit_ms / 1000 * 3 + 1
    timed_out = [False]

    def kill():
        timed_out[0] = True
        kill_group()

    timer = threading.Timer(wall_limit, kill)
    start = time.perf_counter()
    timer.start()
    _, status, ru = os.wait4(proc.pid, 0)
    wall_ms = int((time.perf_counter() - start) * 1000)
    timer.cancel()
    proc.returncode = os.waitstatus_to_exitcode(status)  # stop Popen from waiting again
    kill_strays()
    for t in threads:
        t.join(timeout=2)

    cpu_ms = int((ru.ru_utime + ru.ru_stime) * 1000)
    mem_kb = int(ru.ru_maxrss)
    stdout = b"".join(out_buf).decode("utf-8", errors="replace")
    stderr = b"".join(err_buf).decode("utf-8", errors="replace")
    code = proc.returncode

    result = {"id": test["id"], "cpuMs": cpu_ms, "wallMs": wall_ms, "memKb": mem_kb}

    if cpu_ms > time_limit_ms or timed_out[0] or code in (-signal.SIGXCPU, -signal.SIGKILL) and cpu_ms >= time_limit_ms:
        result["verdict"] = "TIME_LIMIT"
    elif out_over[0]:
        result["verdict"] = "RUNTIME_ERROR"
        result["message"] = "Output limit exceeded"
    elif mem_kb > memory_limit_mb * 1024 or (code != 0 and "MemoryError" in stderr):
        result["verdict"] = "MEMORY_LIMIT"
    elif code == -signal.SIGKILL:
        # Killed without hitting the CPU limit: most likely the container OOM killer.
        result["verdict"] = "MEMORY_LIMIT"
    elif code != 0:
        result["verdict"] = "RUNTIME_ERROR"
        last = [line for line in stderr.strip().splitlines() if line.strip()]
        result["message"] = last[-1][:300] if last else f"Exit code {code}"
    elif tokens(stdout) == tokens(test.get("expected", "")):
        result["verdict"] = "ACCEPTED"
    else:
        result["verdict"] = "WRONG_ANSWER"

    return result, stdout, stderr


def harden_self():
    """Make this process non-dumpable.

    The harness holds every test's expected output in memory, and the submission runs
    as the same uid. A non-dumpable process's /proc/<pid>/{mem,environ,fd} are owned by
    root and ptrace is refused, whatever the host's Yama ptrace scope is.
    """
    PR_SET_DUMPABLE = 4
    try:
        libc = ctypes.CDLL(None, use_errno=True)
        if libc.prctl(PR_SET_DUMPABLE, 0, 0, 0, 0) != 0:
            raise OSError(ctypes.get_errno(), "prctl failed")
    except Exception as e:  # never judge without the protection
        print(json.dumps({"compileError": None, "tests": [], "fatal": f"harden failed: {e}"}))
        sys.exit(2)


def main():
    harden_self()
    job = json.loads(sys.stdin.read())
    with open(SOLUTION, "w", encoding="utf-8") as f:
        f.write(job["code"])

    try:
        compile(job["code"], "solution.py", "exec")
    except SyntaxError as e:
        msg = f"{e.__class__.__name__}: {e.msg} (line {e.lineno})"
        print(json.dumps({"compileError": msg, "tests": []}))
        return
    except Exception as e:  # e.g. ValueError for null bytes
        print(json.dumps({"compileError": f"{e.__class__.__name__}: {e}", "tests": []}))
        return

    tl = int(job.get("timeLimitMs", 2000))
    ml = int(job.get("memoryLimitMb", 256))
    stop = bool(job.get("stopOnFirstFailure", True))
    echo = bool(job.get("returnOutput", False))

    results = []
    for test in job["tests"]:
        r, out, err = run_test(test, tl, ml)
        if echo:
            r["stdout"] = out[:RETURN_CAP]
            r["stderr"] = err[-RETURN_CAP:]
        results.append(r)
        if stop and r["verdict"] != "ACCEPTED":
            break

    print(json.dumps({"compileError": None, "tests": results}))


if __name__ == "__main__":
    main()
