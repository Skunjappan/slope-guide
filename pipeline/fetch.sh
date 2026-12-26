#!/bin/sh
# Downloads the source packs (about 1.4 GB, trimmed to about 100 MB) into pipeline/src
set -e
cd "$(dirname "$0")"; mkdir -p src/packs src/izzy-trail-data/resorts
curl -sfL -o src/izzy-trail-data/resorts/deer-valley.json https://raw.githubusercontent.com/izzywolfai/izzy-trail-data/HEAD/resorts/deer-valley.json
for x in deer-valley/v8 snowbird/v10 copper-mountain/v9 steamboat/v3 crystal-mountain/v9 jackson-hole-mountain/v8 killington/v8 aspen-snowmass/v5 mont-tremblant-resort-station-mont-tremblant/v5 bigsky/v14; do s=${x%/*}
  [ -f "src/packs/$s/features.json" ] && continue
  curl -fL --retry 3 -o tmp.zip "https://github.com/drewkeriazes-personal/MapPacker-SnowboardAnywhere/releases/download/$x/$s.zip"
  mkdir -p "src/packs/$s"; unzip -qo tmp.zip meta.json features.json 'coarse/*' canopy.png -d "src/packs/$s"; rm tmp.zip; echo "done $s"
done
