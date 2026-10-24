"""Offline checks: no AWS, no containers started; Docker is used only to parse Compose."""
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("aws_render_env", ROOT / "scripts/aws-render-env.py")
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)


def parameters(password="dummy", jwt="dummy-jwt"):
    return {"Parameters": [
        {"Name": "/anlyzr/test/POSTGRES_PASSWORD", "Value": password},
        {"Name": "/anlyzr/test/JWT_SECRET", "Value": jwt},
    ]}


class EnvironmentTests(unittest.TestCase):
    def test_missing_secret_fails(self):
        with self.assertRaises(ValueError):
            renderer.render({"Parameters": []}, "/anlyzr/test", "us-east-1")

    def test_newline_and_nested_name_rejected(self):
        with self.assertRaises(ValueError):
            renderer.render(parameters("one\ntwo"), "/anlyzr/test", "us-east-1")
        data = parameters()
        data["Parameters"][0]["Name"] += "/NESTED"
        with self.assertRaises(ValueError):
            renderer.render(data, "/anlyzr/test", "us-east-1")

    @unittest.skipUnless(shutil.which("docker"), "Docker CLI needed only for dotenv parser")
    def test_compose_literal_roundtrip(self):
        # Include characters that previously expanded, broke quoting or changed value.
        password = "dummy$HOME#with apostrophe' and slash\\end"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "dummy.env"
            path.write_text(renderer.render(parameters(password), "/anlyzr/test", "us-east-1"), encoding="utf-8")
            result = subprocess.run(["docker", "compose", "--env-file", str(path),
                                     "-f", str(ROOT / "docker-compose.aws-test.yml"), "config", "--format", "json"],
                                    check=True, capture_output=True, text=True)
            services = json.loads(result.stdout)["services"]
            # Compose's serialized config escapes literal dollars for safe re-import.
            self.assertEqual(password, services["postgres"]["environment"]["POSTGRES_PASSWORD"].replace("$$", "$"))
            self.assertEqual(password, services["backend"]["environment"]["DATABASE_PASSWORD"].replace("$$", "$"))
            self.assertEqual("disabled", services["backend"]["environment"]["EMAIL_PROVIDER"])
            self.assertEqual("127.0.0.1", services["frontend"]["ports"][0]["host_ip"])
            self.assertNotIn("ports", services["postgres"])
            self.assertNotIn("ports", services["backend"])


if __name__ == "__main__":
    unittest.main()
