# Sandbox image for running untrusted Python submissions.
# The judge starts one short-lived container per submission with:
#   --network none --read-only --tmpfs /work --cap-drop ALL
#   --security-opt no-new-privileges --pids-limit --memory --cpus
# and pipes a JSON job on stdin. harness.py prints a JSON result on stdout.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONHASHSEED=0

COPY harness.py /opt/codeza/harness.py
RUN chmod 0555 /opt/codeza/harness.py

# Run as nobody. /work is a tmpfs provided at run time.
USER 65534:65534
WORKDIR /work

ENTRYPOINT ["python3", "-I", "-B", "/opt/codeza/harness.py"]
