import json

with open(r'frontend/src/components/WorkSpace/toolCatalog.js', 'r', encoding='utf-8') as f:
    text = f.read()

# Parse FREE_TOOL_CATALOG using a regex or js parser
import re

tools = []
# split at { id:
raw_tools = re.split(r'\{\s*id:\s*["\']', text)[1:]

for rt in raw_tools:
    tool_id = rt.split("'", 1)[0].split('"', 1)[0]
    
    def get_field(field_name):
        m = re.search(r'\b' + field_name + r':\s*([`\'"])(.*?)\1', rt, re.DOTALL)
        if m:
            return m.group(2)
        # Check boolean
        m2 = re.search(r'\b' + field_name + r':\s*(true|false)', rt)
        if m2:
            return m2.group(1) == "true"
        return ""

    name = get_field("name")
    short_label = get_field("shortLabel")
    category = get_field("category")
    license_val = get_field("license")
    mode = get_field("mode")
    lang = get_field("language")
    live_monitored = get_field("liveMonitored")
    embed_url = get_field("embedUrl")
    desc = get_field("description")

    tools.append({
        "id": tool_id,
        "name": name,
        "shortLabel": short_label,
        "category": category,
        "license": license_val,
        "mode": mode,
        "language": lang,
        "liveMonitored": live_monitored,
        "embedUrl": embed_url,
        "description": desc
    })

print(f"Parsed {len(tools)} tools from FREE_TOOL_CATALOG.")

# Parse SECTOR_TOOL_MAP
sector_map = {}
sm_match = re.search(r'export const SECTOR_TOOL_MAP = \{(.*?)\};', text, re.DOTALL)
if sm_match:
    for sector_block in re.findall(r'["\']?([a-zA-Z0-9_-]+)["\']?\s*:\s*\[(.*?)\]', sm_match.group(1), re.DOTALL):
        s_id = sector_block[0]
        ids = [i.strip(' "\'\r\n') for i in sector_block[1].split(',') if i.strip(' "\'\r\n')]
        sector_map[s_id] = ids

# Parse WORK_SPACE_SECTORS
sectors = []
sec_match = re.search(r'export const WORK_SPACE_SECTORS = \[(.*?)\];', text, re.DOTALL)
if sec_match:
    for block in re.findall(r'\{([^{}]+)\}', sec_match.group(1)):
        id_m = re.search(r'id:\s*["\']([^"\']+)["\']', block)
        name_m = re.search(r'name:\s*["\']([^"\']+)["\']', block)
        tag_m = re.search(r'tagline:\s*["\']([^"\']+)["\']', block)
        if id_m and name_m:
            sectors.append({
                "id": id_m.group(1),
                "name": name_m.group(1),
                "tagline": tag_m.group(1) if tag_m else "",
                "tools": sector_map.get(id_m.group(1), [])
            })

with open("scratch/catalog_dump.json", "w", encoding="utf-8") as out:
    json.dump({"sectors": sectors, "tools": tools}, out, indent=2)

print("Saved catalog_dump.json successfully")
