#!/usr/bin/env bash
# qa.sh '<js>' : inietta qa-lib.js (window.Q) nell'iPhone reale e valuta <js> (può usare await e Q.*; usare `return`).
D="$(cd "$(dirname "$0")" && pwd)"
LIB="$(cat "$D/qa-lib.js")"
exec "$D/dbg.sh" --url-contains spese.andrea-mauri eval "(async()=>{ ${LIB}
 return await (async()=>{ $1 })(); })()"
