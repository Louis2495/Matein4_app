#!/usr/bin/env bash
set -euo pipefail

destination=${1:?Provide a directory for the classifier files}
mkdir -p "$destination"
destination=$(cd "$destination" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
source_url=https://github.com/georg-wolflein/chesscog/releases/download/0.1.0

curl -fLsS --retry 2 "$source_url/occupancy_classifier.zip" -o occupancy_classifier.zip
curl -fLsS --retry 2 "$source_url/piece_classifier.zip" -o piece_classifier.zip
curl -fLsS --retry 2 'https://github.com/georg-wolflein/chesscog/releases/download/0.2.7/transfer_learning_models.zip' -o transfer.zip
sha256sum -c <<'CHECKSUMS'
c0c5933b7e882abe349b99ba38e7b47b5f706dcf6134d6ca5a2afd556e8abc35  occupancy_classifier.zip
28321e05789dbe86c2bc072f5dca38fe34f6a3010993846051cd815fc1fe533a  piece_classifier.zip
d8cc1843fa9a59679881b9cf7c9c6984a024bc561695f705be05f7d274c1898b  transfer.zip
CHECKSUMS

for classifier in occupancy_classifier piece_classifier; do
    mkdir -p "$destination/$classifier"
    unzip -jo "$classifier.zip" '*.pt' '*.yaml' -d "$destination/$classifier"
done

mkdir -p "$destination/transfer"
unzip -o transfer.zip '*.pt' '*.yaml' -d "$destination/transfer"
