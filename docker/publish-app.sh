#!/usr/bin/env bash
# Writes the Home Assistant app repository for one version into a new folder.
# Home Assistant offers an update when the version in it changes.
set -euo pipefail

version=${1:?usage: docker/publish-app.sh <version> <folder>}
folder=${2:?usage: docker/publish-app.sh <version> <folder>}

mkdir -p "$folder"
cp home-assistant/repository.yaml "$folder/"
cp -R home-assistant/cooling_crm "$folder/"
sed -i.bak "s/^version: .*/version: \"$version\"/" "$folder/cooling_crm/config.yaml"
rm "$folder/cooling_crm/config.yaml.bak"
grep -qx "version: \"$version\"" "$folder/cooling_crm/config.yaml"
