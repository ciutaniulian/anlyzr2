"""Render SSM results as literal Compose dotenv values; never shell-source this file."""
import json
import re
import sys


def render(data, prefix, region):
    prefix = prefix.rstrip("/") + "/"
    values = {}
    for parameter in data.get("Parameters", []):
        name = parameter["Name"]
        if not name.startswith(prefix):
            raise ValueError("Parameter outside configured prefix")
        key, value = name[len(prefix):], parameter["Value"]
        if not re.fullmatch(r"[A-Z][A-Z0-9_]*", key) or any(c in value for c in "\r\n\0"):
            raise ValueError("Unsupported parameter name or multiline value")
        if key in values:
            raise ValueError("Duplicate parameter")
        values[key] = value
    for key in ("POSTGRES_PASSWORD", "JWT_SECRET"):
        if not values.get(key):
            raise ValueError("Missing mandatory secret: " + key)
    values.setdefault("AWS_REGION", region)
    # Single quotes preserve $, # and backslashes literally in Compose dotenv.
    return "".join(key + "='" + value.replace("'", "\\'") + "'\n"
                   for key, value in sorted(values.items()))


if __name__ == "__main__":
    try:
        sys.stdout.write(render(json.load(sys.stdin), sys.argv[1], sys.argv[2]))
    except (ValueError, KeyError, TypeError):
        sys.exit("[secrets] Invalid or incomplete SSM configuration; values withheld.")
