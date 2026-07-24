#!/usr/bin/env python3
"""
Head-to-head benchmark on the SHARED core endpoints (both are Docmost 0.95.0).
Usage: compare_bench.py <base_url> <app_container_name> <label>
Bases endpoints are OURS only (upstream community lacks them) and are excluded here.
"""
import json, urllib.request, urllib.error, http.cookiejar, time, subprocess, statistics, sys

BASE=sys.argv[1].rstrip("/")+"/api"
CONTAINER=sys.argv[2]
LABEL=sys.argv[3]
EMAIL=sys.argv[4] if len(sys.argv)>4 else "bench@test.local"
PW="Password123!"
REPEATS=5; ITERS=30

cj=http.cookiejar.CookieJar()
op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def call(p,b=None):
    r=urllib.request.Request(f"{BASE}/{p}",data=json.dumps(b or {}).encode(),headers={"content-type":"application/json"})
    t=time.perf_counter()
    try: x=op.open(r,timeout=60);raw=x.read().decode();c=x.status
    except urllib.error.HTTPError as e: raw=e.read().decode();c=e.code
    dt=(time.perf_counter()-t)*1000
    j=json.loads(raw) if raw else {}
    if isinstance(j,dict) and "data" in j and "success" in j: j=j["data"]
    return c,j,dt
def rss_mib():
    out=subprocess.run(["docker","stats","--no-stream","--format","{{.MemUsage}}",CONTAINER],capture_output=True,text=True).stdout.strip()
    try:
        v=out.split("/")[0].strip()
        return float(v.replace("GiB",""))*1024 if "GiB" in v else float(v.replace("MiB",""))
    except Exception: return float("nan")

# bootstrap (fresh stack -> setup creates EMAIL; existing -> login EMAIL)
st,_,_=call("auth/setup",{"name":"Bench Admin","email":EMAIL,"password":PW,"workspaceName":"BenchWS"})
if st not in (200,201):
    call("auth/login",{"email":EMAIL,"password":PW})

_,sp,_=call("spaces/create",{"name":"CmpSpace","slug":"cmpspace"})
sid=sp.get("id") if isinstance(sp,dict) else None
if not sid:
    _,sl,_=call("spaces"); sid=(sl.get("items") or [{}])[0].get("id")

# a page to GET
_,pg,_=call("pages/create",{"spaceId":sid,"title":"getme"})
pid=pg.get("id") if isinstance(pg,dict) else None

idle=statistics.mean([rss_mib() for _ in range(5)])

def a_login(): c,_,dt=call("auth/login",{"email":EMAIL,"password":PW}); return c,dt
def a_pcreate(): c,_,dt=call("pages/create",{"spaceId":sid,"title":"p"}); return c,dt
def a_pget(): c,_,dt=call("pages/info",{"pageId":pid}); return c,dt
def a_search(): c,_,dt=call("search",{"query":"get"}); return c,dt
def a_spaces(): c,_,dt=call("spaces",{"page":1}); return c,dt

actions=[("auth/login",a_login),("pages/create",a_pcreate),("pages/info (get)",a_pget),
         ("search",a_search),("spaces list",a_spaces)]
res={}
for label,fn in actions:
    means=[]
    for _ in range(REPEATS):
        lat=[fn()[1] for _ in range(ITERS) ]
        # re-time filtering only 2xx
        lat=[]
        for _ in range(ITERS):
            c,dt=fn()
            if c in (200,201): lat.append(dt)
        if lat: means.append(statistics.mean(lat))
    if means: res[label]=round(statistics.mean(means),2)

out={"label":LABEL,"idle_rss_mib":round(idle,1),"actions":res}
print(json.dumps(out,indent=2))
with open(f"/tmp/claude-1000/-home-main-src-Metabase-HardConvert/144a2b03-50fb-4dc9-975d-feaa2e757b42/scratchpad/cmp_{LABEL}.json","w") as f:
    json.dump(out,f,indent=2)
