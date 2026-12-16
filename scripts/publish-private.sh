#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
repo=lubnik2005/fieldwork
owner=$(gh api --hostname github.com user --jq .login)
[ "$owner" = lubnik2005 ] || { echo "Expected GitHub account lubnik2005" >&2; exit 1; }
url="https://github.com/$repo.git"
if git remote get-url origin >/dev/null 2>&1; then
  [ "$(git remote get-url --push --all origin)" = "$url" ] || { echo "Unexpected origin. Stopping." >&2; exit 1; }
else
  GH_HOST=github.com gh repo create "$repo" --private --description "Fieldwork construction project management"
  git remote add origin "$url"
fi
visibility=$(gh api --hostname github.com "repos/$repo" --jq .visibility)
[ "$visibility" = private ] || { echo "Private visibility not verified. Stopping." >&2; exit 1; }
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin main
test "$(gh api --hostname github.com "repos/$repo/commits/main" --jq .sha)" = "$(git rev-parse main)"
echo "Verified https://github.com/$repo"
