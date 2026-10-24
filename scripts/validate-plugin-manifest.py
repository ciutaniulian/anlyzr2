import json
import sys
from pathlib import Path

def main():
    errors = []

    # 1. Validate plugin.json
    plugin_path = Path("plugins/anlyzr/plugin.json")
    if not plugin_path.exists():
        errors.append(f"{plugin_path} does not exist")
    else:
        try:
            with open(plugin_path, "r", encoding="utf-8") as f:
                plugin_data = json.load(f)
            
            if not isinstance(plugin_data.get("name"), str) or not plugin_data["name"]:
                errors.append("plugin.json: 'name' must be a non-empty string")
            if not isinstance(plugin_data.get("displayName"), str) or not plugin_data["displayName"]:
                errors.append("plugin.json: 'displayName' must be a non-empty string")
            if not isinstance(plugin_data.get("description"), str) or not plugin_data["description"]:
                errors.append("plugin.json: 'description' must be a non-empty string")
            
            prompts = plugin_data.get("suggestedPrompts")
            if not isinstance(prompts, list) or len(prompts) < 3:
                errors.append(f"plugin.json: 'suggestedPrompts' must be a list of at least 3 prompts, got: {prompts}")
            else:
                for idx, p in enumerate(prompts):
                    if not isinstance(p, str) or not p.strip():
                        errors.append(f"plugin.json: suggestedPrompts[{idx}] must be a non-empty string")
            print("plugin.json: Valid JSON and schema!")
        except Exception as e:
            errors.append(f"plugin.json: JSON parsing failed: {e}")

    # 2. Validate mcp_config.json
    mcp_path = Path("plugins/anlyzr/mcp_config.json")
    if not mcp_path.exists():
        errors.append(f"{mcp_path} does not exist")
    else:
        try:
            with open(mcp_path, "r", encoding="utf-8") as f:
                mcp_data = json.load(f)
            
            servers = mcp_data.get("mcpServers", {})
            if "anlyzr" not in servers:
                errors.append("mcp_config.json: 'mcpServers.anlyzr' missing")
            else:
                anlyzr_srv = servers["anlyzr"]
                if anlyzr_srv.get("command") != "npx":
                    errors.append(f"mcp_config.json: command expected 'npx', got '{anlyzr_srv.get('command')}'")
                
                args = anlyzr_srv.get("args", [])
                expected_args = ["-y", "tsx", "scripts/anlyzr-mcp.ts"]
                if args != expected_args:
                    errors.append(f"mcp_config.json: args expected {expected_args}, got {args}")
                
                env = anlyzr_srv.get("env", {})
                if not env.get("ANLYZR_API_URL"):
                    errors.append("mcp_config.json: env.ANLYZR_API_URL missing")
                if "ANLYZR_API_KEY" not in env:
                    errors.append("mcp_config.json: env.ANLYZR_API_KEY missing")
            print("mcp_config.json: Valid JSON and schema!")
        except Exception as e:
            errors.append(f"mcp_config.json: JSON parsing failed: {e}")

    # 3. Check referenced files
    for rel_path in [
        "plugins/anlyzr/skills/business-validation/SKILL.md",
        "plugins/anlyzr/rules/AGENTS.md",
        "plugins/anlyzr/README.md"
    ]:
        p = Path(rel_path)
        if not p.exists() or p.stat().st_size == 0:
            errors.append(f"Plugin asset missing or empty: {rel_path}")

    if errors:
        print(f"FAILED with {len(errors)} error(s):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        sys.exit(1)
    else:
        print("SUCCESS: Antigravity plugin manifest and bridge configuration verified cleanly!")

if __name__ == "__main__":
    main()
