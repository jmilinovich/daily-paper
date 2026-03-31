#!/bin/bash
# Generate newspaper-style illustrations for each story via DALL-E 3
set -e

OUT="public/img"
mkdir -p "$OUT"

generate() {
  local name="$1"
  local prompt="$2"

  if [ -f "$OUT/$name.png" ]; then
    echo "⏭  $name already exists, skipping"
    return
  fi

  echo "🎨 Generating $name..."

  response=$(curl -s https://api.openai.com/v1/images/generations \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $OPENAI_API_KEY" \
    -d "{
      \"model\": \"dall-e-3\",
      \"prompt\": \"$prompt\",
      \"n\": 1,
      \"size\": \"1792x1024\",
      \"quality\": \"standard\",
      \"style\": \"natural\"
    }")

  url=$(echo "$response" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['url'])" 2>/dev/null)

  if [ -z "$url" ]; then
    echo "❌ Failed to generate $name"
    echo "$response" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('error',{}).get('message','unknown error'))" 2>/dev/null
    return 1
  fi

  curl -s "$url" -o "$OUT/$name.png"
  echo "✅ $name saved"
}

# Lead: Pretext / browser text measurement breakthrough
generate "lead" "A detailed black and white pen-and-ink illustration in the style of a 19th century newspaper engraving. The scene shows a massive open book with columns of perfectly typeset text floating above it, transforming into streams of mathematical symbols and geometric lines. The text appears to be measuring itself, with tiny rulers and calipers between the letters. A vintage web browser window frame surrounds the scene. No color, crosshatch shading only, newspaper print aesthetic."

# Secondary: Situational awareness / AI trajectory
generate "editorial" "A black and white pen-and-ink editorial illustration in the style of a New York Times op-ed drawing. A lone figure stands at the edge of a cliff, looking through a telescope at a distant horizon where geometric shapes and neural network nodes glow faintly. Below the cliff, a crowd of people walk by obliviously looking at their phones. Crosshatch shading, moody atmosphere, newspaper editorial style. No color."

# Tertiary: Design intelligence / Layout Ventures
generate "business" "A black and white pen-and-ink illustration in newspaper engraving style. An architect's drafting table with blueprints, but instead of building plans the blueprints show UI layouts and typography grids. A compass and protractor measure the golden ratio between design elements. Mathematical equations float above the workspace. Clean crosshatch shading, no color, vintage technical illustration aesthetic."

echo ""
echo "Done! Generated images in $OUT/"
