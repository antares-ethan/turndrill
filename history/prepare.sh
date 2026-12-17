#!/usr/bin/env bash
# Run with an empty, isolated HOME, cwd at the history directory.
set -euo pipefail
: "${LAB:?Set LAB to a fresh absolute scratch directory}"
mkdir "$LAB"
# npm can treat a symlinked prefix (e.g. macOS /tmp) as a missing lock entry.
LAB=$(cd "$LAB" && pwd -P)
mkdir "$LAB/tdeps"
echo '{"type":"module","private":true}' > "$LAB/tdeps/package.json"
npm install --prefix "$LAB/tdeps" --ignore-scripts --no-audit --no-fund effect@4.1.2
echo '{"private":true}' > "$LAB/package.json"
npm install --prefix "$LAB" --ignore-scripts --no-audit --no-fund tsx@4.23.16
while read -r name repo revision; do
  case "$name" in
    acp*)
      mkdir "$LAB/$name"
      curl -qfsSL --retry 2 "https://codeload.github.com/$repo/tar.gz/$revision" -o "$LAB/$name.tgz"
      tar -xzf "$LAB/$name.tgz" -C "$LAB/$name" --strip-components=1
      npm ci --prefix "$LAB/$name" --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund
      ;;
    t3*)
      dest=$LAB/tdeps/$name
      mkdir -p "$dest"/{_generated,_internal}
      for file in client.ts errors.ts protocol.ts _generated/{schema,meta}.gen.ts _internal/{shared,stdio}.ts; do
        url="https://api.github.com/repos/$repo/contents/packages/effect-codex-app-server/src/$file?ref=$revision"
        if [[ "$file" == _generated/schema.gen.ts ]]; then
          # Avoid interrupted multi-megabyte downloads on the contents endpoint.
          blob=90869b56aa89dde5b0d5866d728a24492df06cde
          if [[ "$name" == t31 ]]; then blob=50fa95918b43057612ef7c62c753a5529b1b9718; fi
          url="https://api.github.com/repos/$repo/git/blobs/$blob"
        fi
        curl -qfsSL --http1.1 --compressed --retry 2 -H 'Accept: application/vnd.github.raw+json' \
          "$url" \
          -o "$dest/$file"
      done
      cp t3.mjs "$dest/"
      ;;
  esac
done < revisions.txt
(cd "$LAB" && shasum -a 256 -c -) < sources.sha256
