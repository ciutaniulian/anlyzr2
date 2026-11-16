import json
import re
from datetime import datetime, timezone

# Load corpus
with open('corpus/manifest.json', 'r', encoding='utf-8') as f:
    manifest = json.load(f)

with open('corpus/questions.jsonl', 'r', encoding='utf-8') as f:
    questions = [json.loads(line) for line in f]

with open('corpus/best-practices.jsonl', 'r', encoding='utf-8') as f:
    best_practices = [json.loads(line) for line in f]

print(f"Total BPs in manifest: {len(best_practices)}")
print(f"Total Qs in manifest: {len(questions)}")
