import re

with open(r'frontend/src/components/WorkSpace/toolCatalog.js', 'r', encoding='utf-8') as f:
    text = f.read()

# Match sectors
sectors_match = re.search(r'export const WORK_SPACE_SECTORS = \[(.*?)\];', text, re.DOTALL)
print("Sectors found:")
if sectors_match:
    for block in re.findall(r'\{([^{}]+)\}', sectors_match.group(1)):
        id_m = re.search(r'id:\s*["\']([^"\']+)["\']', block)
        name_m = re.search(r'name:\s*["\']([^"\']+)["\']', block)
        tag_m = re.search(r'tagline:\s*["\']([^"\']+)["\']', block)
        if id_m and name_m:
            print(f"Sector: {id_m.group(1)} | {name_m.group(1)} | {tag_m.group(1) if tag_m else ''}")

print("\n--- ALL TOOLS IN CATALOG ---")
# Split by id:
tool_blocks = re.split(r'\{\s*id:', text)[1:]
print(f"Total tool blocks: {len(tool_blocks)}")

tools_data = []
for idx, b in enumerate(tool_blocks, 1):
    id_m = re.match(r'\s*["\']([^"\']+)["\']', b)
    name_m = re.search(r'name:\s*["\']([^"\']+)["\']', b)
    short_m = re.search(r'shortLabel:\s*["\']([^"\']+)["\']', b)
    category_m = re.search(r'category:\s*["\']([^"\']+)["\']', b)
    license_m = re.search(r'license:\s*["\']([^"\']+)["\']', b)
    mode_m = re.search(r'mode:\s*["\']([^"\']+)["\']', b)
    lang_m = re.search(r'language:\s*["\']([^"\']+)["\']', b)
    sector_m = re.search(r'sector:\s*["\']([^"\']+)["\']', b)
    url_m = re.search(r'embedUrl:\s*["\']([^"\']+)["\']', b)
    desc_m = re.search(r'description:\s*["\']([^"\']+)["\']', b)

    tool_id = id_m.group(1) if id_m else "unknown"
    name = name_m.group(1) if name_m else ""
    embed_url = url_m.group(1) if url_m else ""
    mode = mode_m.group(1) if mode_m else ""
    sector = sector_m.group(1) if sector_m else ""
    category = category_m.group(1) if category_m else ""
    license_str = license_m.group(1) if license_m else ""
    
    tools_data.append({
        "id": tool_id,
        "name": name,
        "category": category,
        "mode": mode,
        "sector": sector,
        "embedUrl": embed_url,
        "license": license_str
    })
    print(f"[{idx}] {tool_id} | {name} | mode={mode} | sector={sector} | embedUrl={embed_url}")

with open("scratch/tools_summary.txt", "w", encoding="utf-8") as out:
    for t in tools_data:
        out.write(str(t) + "\n")
