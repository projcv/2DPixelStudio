#!/usr/bin/env python3
"""Python wrapper for Pixel Animation Studio: Deterministic Frame Renderer."""
import subprocess
import sys

if __name__ == "__main__":
    cmd = ["npx", "tsx", "src/cli.ts", "render", *sys.argv[1:]]
    sys.exit(subprocess.call(cmd, shell=(sys.platform == "win32")))
