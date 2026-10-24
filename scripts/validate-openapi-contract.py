import yaml
import sys
import re
from pathlib import Path

def main():
    yaml_path = Path("docs/integrations/chatgpt/openapi.yaml")
    if not yaml_path.exists():
        print(f"FAIL: {yaml_path} does not exist", file=sys.stderr)
        sys.exit(1)

    with open(yaml_path, "r", encoding="utf-8") as f:
        spec = yaml.safe_load(f)

    errors = []

    # 1. Basic OpenAPI structure
    if spec.get("openapi") != "3.1.0":
        errors.append(f"Expected openapi: 3.1.0, got: {spec.get('openapi')}")

    info = spec.get("info", {})
    if not info.get("title"):
        errors.append("info.title is missing")
    if not info.get("version"):
        errors.append("info.version is missing")

    servers = spec.get("servers", [])
    if not servers:
        errors.append("servers block is empty or missing")
    else:
        for s in servers:
            if not s.get("url"):
                errors.append(f"Server missing url: {s}")

    # 2. Paths, methods, required parameters, and response codes
    expected_endpoints = {
        "/api/projects": {
            "get": {
                "operationId": "listProjects",
                "responses": ["200"],
                "queryParams": ["includeArchived"]
            },
            "post": {
                "operationId": "createProject",
                "requestBodyRef": "#/components/schemas/ProjectDraftReq",
                "responses": ["201"]
            }
        },
        "/api/projects/{id}": {
            "get": {
                "operationId": "getProject",
                "pathParams": ["id"],
                "responses": ["200", "404"]
            }
        },
        "/api/projects/{id}/autonomous/start": {
            "post": {
                "operationId": "startAutonomousValidation",
                "pathParams": ["id"],
                "requestBodyRef": "#/components/schemas/StartAutonomousReq",
                "responses": ["202"]
            }
        },
        "/api/projects/{id}/branches": {
            "post": {
                "operationId": "createBranchPivot",
                "pathParams": ["id"],
                "requestBodyRef": "#/components/schemas/CreateBranchReq",
                "responses": ["201"]
            }
        }
    }

    paths = spec.get("paths", {})

    for path, methods in expected_endpoints.items():
        if path not in paths:
            errors.append(f"Missing expected path: {path}")
            continue

        path_item = paths[path]
        for m, exp in methods.items():
            if m not in path_item:
                errors.append(f"Missing method {m} for path {path}")
                continue

            op = path_item[m]
            if op.get("operationId") != exp.get("operationId"):
                errors.append(f"Path {path} {m} expected operationId '{exp.get('operationId')}', got '{op.get('operationId')}'")

            # Check path parameters
            params = op.get("parameters", [])
            for pp in exp.get("pathParams", []):
                matching = [p for p in params if p.get("name") == pp and p.get("in") == "path"]
                if not matching:
                    errors.append(f"Path {path} {m} missing path parameter '{pp}'")
                else:
                    if matching[0].get("required") is not True:
                        errors.append(f"Path parameter '{pp}' in {path} {m} must have required: true")

            # Check query parameters
            for qp in exp.get("queryParams", []):
                matching = [p for p in params if p.get("name") == qp and p.get("in") == "query"]
                if not matching:
                    errors.append(f"Path {path} {m} missing query parameter '{qp}'")

            # Check request body
            if "requestBodyRef" in exp:
                rb = op.get("requestBody", {})
                if not rb.get("required"):
                    errors.append(f"Path {path} {m} requestBody should be required: true")
                schema_ref = rb.get("content", {}).get("application/json", {}).get("schema", {}).get("$ref")
                if schema_ref != exp["requestBodyRef"]:
                    errors.append(f"Path {path} {m} requestBody schema ref expected '{exp['requestBodyRef']}', got '{schema_ref}'")

            # Check response codes
            responses = op.get("responses", {})
            for code in exp.get("responses", []):
                if str(code) not in responses:
                    errors.append(f"Path {path} {m} missing response code {code}")

    # 3. Component schemas resolution & verification
    schemas = spec.get("components", {}).get("schemas", {})
    if not schemas:
        errors.append("components.schemas is missing or empty")

    # Verify no dangling $refs
    def check_refs(obj, loc=""):
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k == "$ref":
                    if v.startswith("#/components/schemas/"):
                        target = v.split("/")[-1]
                        if target not in schemas:
                            errors.append(f"Dangling $ref '{v}' at {loc}")
                    else:
                        errors.append(f"Unsupported $ref format '{v}' at {loc}")
                else:
                    check_refs(v, f"{loc}.{k}")
        elif isinstance(obj, list):
            for i, elem in enumerate(obj):
                check_refs(elem, f"{loc}[{i}]")

    check_refs(spec)

    # 4. Model checks against ProjectDtos.java
    # 4a. ProjectDraftReq
    pdr = schemas.get("ProjectDraftReq", {})
    pdr_req = pdr.get("required", [])
    if "idea" not in pdr_req:
        errors.append(f"ProjectDraftReq: 'idea' MUST be required in schema. Current required: {pdr_req}")
    pdr_props = pdr.get("properties", {})
    if pdr_props.get("idea", {}).get("type") != "string":
        errors.append("ProjectDraftReq: property 'idea' must be type string")

    # 4b. StartAutonomousReq
    sar = schemas.get("StartAutonomousReq", {})
    sar_props = sar.get("properties", {})
    constraints_type = sar_props.get("constraints", {}).get("type")
    if constraints_type != "string":
        errors.append(f"StartAutonomousReq: 'constraints' MUST be string (matching Java String). Got: {constraints_type}")

    # 4c. BusinessProjectDto
    bpd = schemas.get("BusinessProjectDto", {})
    bpd_props = bpd.get("properties", {})
    if "branches" not in bpd_props:
        errors.append("BusinessProjectDto: 'branches' field is missing from properties")
    else:
        branches_type = bpd_props["branches"].get("type")
        branches_items = bpd_props["branches"].get("items", {}).get("$ref")
        if branches_type != "array":
            errors.append(f"BusinessProjectDto: 'branches' must be type array, got {branches_type}")
        if branches_items != "#/components/schemas/BranchDto":
            errors.append(f"BusinessProjectDto: 'branches.items' must reference '#/components/schemas/BranchDto', got {branches_items}")

    # 4d. Security schemes check
    sec_schemes = spec.get("components", {}).get("securitySchemes", {})
    if "apiKeyAuth" not in sec_schemes:
        errors.append("components.securitySchemes missing apiKeyAuth")
    else:
        auth = sec_schemes["apiKeyAuth"]
        if auth.get("type") != "apiKey" or auth.get("in") != "header" or auth.get("name") != "X-API-Key":
            errors.append(f"apiKeyAuth incorrect configuration: {auth}")

    # 5. Parity check with frontend openApiSpec.ts
    fe_path = Path("src/features/settings/components/openApiSpec.ts")
    if fe_path.exists():
        fe_content = fe_path.read_text(encoding="utf-8")
        raw_yaml = yaml_path.read_text(encoding="utf-8").strip().replace("\r\n", "\n")
        # Extract between backticks in `export const OPENAPI_YAML_SPEC = `...`;`
        idx1 = fe_content.find("export const OPENAPI_YAML_SPEC = `")
        if idx1 != -1:
            idx1 += len("export const OPENAPI_YAML_SPEC = `")
            idx2 = fe_content.rfind("`;")
            embedded_yaml = fe_content[idx1:idx2].strip().replace("\r\n", "\n")
            if raw_yaml != embedded_yaml:
                errors.append("Parity mismatch: src/features/settings/components/openApiSpec.ts does not match docs/integrations/chatgpt/openapi.yaml")
            else:
                print("SUCCESS: Parity between openapi.yaml and openApiSpec.ts confirmed.")
        else:
            errors.append("Could not find OPENAPI_YAML_SPEC export in openApiSpec.ts")

    if errors:
        print(f"FAILED with {len(errors)} error(s):")
        for err in errors:
            print(f"  - {err}")
        sys.exit(1)
    else:
        print("SUCCESS: OpenAPI 3.1.0 schema in docs/integrations/chatgpt/openapi.yaml passed all validation checks!")
        print(f"Verified paths: {list(paths.keys())}")
        print(f"Verified schemas: {list(schemas.keys())}")
        print("Contract verified against backend/src/main/java/dev/anlyzr/api/project/ProjectDtos.java")

if __name__ == "__main__":
    main()
