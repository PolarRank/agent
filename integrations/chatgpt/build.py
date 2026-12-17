"""Build and verify the portable Polar Rank package using only the standard library."""

import argparse
import json
import re
import struct
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
SITE = "https://polarrank.ai"
SCHEMA = "https://agent-plugins.org/schemas/1.0.0/"
SKILL = "skills/polarrank/SKILL.md"
ICONS = {"logo": "assets/logo.png", "composerIcon": "assets/icon.png"}
FILES = ("plugin.json", "mcp.json", SKILL, *ICONS.values())
REVIEW_TOOLS = {"polarrank_sites_list", "get_visibility_snapshot", "get_gaps",
                "get_citation_gaps", "list_articles"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(files):
    plugin = json.loads(files["plugin.json"])
    require(plugin["$schema"] == SCHEMA + "plugin.schema.json" and
            plugin["name"] == "polarrank", "Invalid portable manifest")
    require(re.fullmatch(r"\d+\.\d+\.\d+", plugin["version"]), "Invalid version")
    metadata = plugin["extensions"]["com.openai"]
    listing = metadata["interface"]
    for key, limit in {"displayName": 30, "shortDescription": 30, "longDescription": 4000,
                       "developerName": 80}.items():
        require(listing[key].strip() and len(listing[key]) <= limit, f"Invalid {key}")
    require(listing["category"].strip(), "Missing category")
    for key, path in {"websiteURL": "", "supportURL": "/support", "privacyPolicyURL": "/privacy",
                      "termsOfServiceURL": "/terms"}.items():
        require(listing[key] == SITE + path, f"Invalid {key}")
    prompts = listing["defaultPrompt"]
    require(len(set(prompts)) == len(prompts) <= 3 and
            all(p.strip() and len(p) <= 128 and "@" not in p for p in prompts), "Invalid prompts")
    for key, path in ICONS.items():
        data = files[path]
        require(listing[key] == "./" + path and len(data) <= 5 * 1024 * 1024 and
                data.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"), f"Invalid {key}")
        width, height = struct.unpack(">II", data[16:24])
        require(48 <= width == height <= 4096, f"Invalid dimensions for {key}")

    # Check the entire server entry so fixed headers and client secrets cannot slip in.
    auth = {
        "type": "oauth", "client": {"mode": "dcr"}, "baseScopes": ["mcp"],
        "authorizationUrl": SITE + "/oauth/authorize", "tokenUrl": SITE + "/oauth/token",
        "registrationUrl": SITE + "/oauth/register",
    }
    server = {"type": "streamable-http", "url": SITE + "/api/mcp",
              "extensions": {"com.openai": {"auth": auth}}}
    require(json.loads(files["mcp.json"]) == {"$schema": SCHEMA + "mcp.schema.json",
            "mcpServers": {"polarrank": server}}, "Unexpected server or OAuth configuration")
    require(metadata["publication"]["release_notes"].strip(), "Missing release notes")
    require(set(metadata["review"]) == {"test_cases", "commerce", "commerce_description"}, "Keep private review details outside the ZIP")
    cases = metadata["review"]["test_cases"]
    require(set(cases) == {"positive", "negative"} and len(cases["positive"]) == 5 and
            len(cases["negative"]) == 3, "Expected five positive and three negative cases")
    skill = files[SKILL].decode()
    require(skill.startswith("---\nname: polarrank\ndescription: ") and "\n---\n" in skill,
            "Invalid skill header")
    for case in cases["positive"] + cases["negative"]:
        require(case["description"].strip() and case["prompt"].strip() and case["expected_behavior"].strip(), "Incomplete review case")
    for case in cases["positive"]:
        tools = {name.strip() for name in case["tools_triggered"].split(",")}
        require(case["expected_behavior"].strip() and tools <= REVIEW_TOOLS and
                all(f"`{name}`" in skill for name in tools), "Invalid positive review case")
    return cases


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output_dir", type=Path)
    parser.add_argument("--verify", action="store_true", help="Check existing outputs without writing")
    args = parser.parse_args()
    archive = args.output_dir / "polarrank-chatgpt.zip"
    review = args.output_dir / "polar-review.json"
    files = {}
    for name in FILES:
        path = ROOT / name
        require(path.resolve() == path, f"Unexpected symlink at {name}")
        files[name] = path.read_bytes()
    cases = validate(files)
    if not args.verify:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        with ZipFile(archive, "w") as package:
            for name, data in files.items():
                # ZipInfo uses a fixed timestamp instead of the checkout's file times.
                package.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
        review.write_text(json.dumps(cases, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    with ZipFile(archive) as package:
        require(package.namelist() == list(FILES), "Unexpected archive entries")
        for name, data in files.items():
            require(package.read(name) == data, f"Archive mismatch at {name}")
    require(json.loads(review.read_bytes()) == cases, "Review export differs from manifest")
    print("Verified 5 files, OAuth DCR, 5 positive and 3 negative cases")


if __name__ == "__main__":
    main()
