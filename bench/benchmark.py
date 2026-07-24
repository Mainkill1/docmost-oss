#!/usr/bin/env python3
"""
Performance benchmark for the clean-room Docmost OSS fork.
Measures API-action latency + app memory footprint, 5 repeats averaged.
Showcases the low-memory SQL-pushdown base design: a 10k-row base queried at
constant memory via keyset pagination + in-DB filter/sort.
"""
import json, urllib.request, urllib.error, http.cookiejar, time, subprocess, statistics, sys

BASE="http://localhost:8471/api"
APP="wiki-docmost-test-wiki-docmost-1"
DBC="wiki-docmost-test-wiki-docmost-db-1"
N_ROWS=10000
REPEATS=5
ITERS=30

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

def psql(sql):
    return subprocess.run(["docker","exec",DBC,"psql","-U","docmost","-d","docmost","-tAc",sql],
                          capture_output=True,text=True).stdout.strip()

def rss_mib():
    out=subprocess.run(["docker","stats","--no-stream","--format","{{.MemUsage}}",APP],
                       capture_output=True,text=True).stdout.strip()
    # "227.8MiB / 15.5GiB"  -> take the used side
    try:
        val=out.split("/")[0].strip()  # "227.8MiB"
        if "GiB" in val: return float(val.replace("GiB",""))*1024
        return float(val.replace("MiB","").replace("KiB","").replace("B",""))
    except Exception:
        return float("nan")

print("== setup ==")
call("auth/login",{"email":"val@test.local","password":"Password123!"})
_,sl,_=call("spaces"); sid=sl["items"][0]["id"]
_,b,_=call("bases/create",{"spaceId":sid,"name":"BenchBase"}); pid=b.get("pageId") or b.get("id")
# a new base ships with a default primary text property; reuse it as the text field
_,info,_=call("bases/info",{"pageId":pid})
tid=info["properties"][0]["id"]
_,pn,_=call("bases/properties/create",{"pageId":pid,"name":"Score","type":"number"}); nid=pn["id"]
wsid=psql(f"select workspace_id from pages where id='{pid}'")
print(f"base={pid[:8]} wsid={wsid[:8]} text={tid} num={nid}")

idle_rss = statistics.mean([rss_mib() for _ in range(5)])
print(f"idle app RSS: {idle_rss:.1f} MiB")

print(f"== seeding {N_ROWS} rows (SQL, proper jsonb) ==")
seed=(f"INSERT INTO base_rows (page_id, cells, position, workspace_id) "
      f"SELECT '{pid}', jsonb_build_object('{tid}', 'row'||g, '{nid}', g), lpad(g::text,8,'0'), '{wsid}' "
      f"FROM generate_series(1,{N_ROWS}) g")
t=time.perf_counter(); psql(seed); print(f"seeded in {time.perf_counter()-t:.1f}s")
cnt=psql(f"select count(*) from base_rows where page_id='{pid}'")
print(f"rows now: {cnt}")

# --- actions: (label, thunk returning (code, latency_ms)) ---
def a_login():   c,_,dt=call("auth/login",{"email":"val@test.local","password":"Password123!"}); return c,dt
def a_page_new():c,r,dt=call("pages/create",{"spaceId":sid,"title":"p"}); return c,dt
def a_rows():    c,_,dt=call("bases/rows",{"pageId":pid,"limit":50}); return c,dt
def a_filter():  c,_,dt=call("bases/rows",{"pageId":pid,"limit":50,"filter":{"propertyId":nid,"op":"gte","value":N_ROWS//2}}); return c,dt
def a_sort():    c,_,dt=call("bases/rows",{"pageId":pid,"limit":50,"sorts":[{"propertyId":nid,"direction":"desc"}]}); return c,dt
def a_search():  c,_,dt=call("search",{"query":"row"}); return c,dt
def a_baseinfo():c,_,dt=call("bases/info",{"pageId":pid}); return c,dt

actions=[("auth/login",a_login),("pages/create",a_page_new),("bases/info",a_baseinfo),
         (f"bases/rows list (of {N_ROWS})",a_rows),("bases/rows filter (gte, in-DB)",a_filter),
         ("bases/rows sort desc (in-DB)",a_sort),("search",a_search)]

print(f"\n== timing: {REPEATS} repeats x {ITERS} iters, avg of per-repeat means ==")
rss_load=[]
results={}
for label,fn in actions:
    repeat_means=[]
    for _ in range(REPEATS):
        lat=[]
        for _ in range(ITERS):
            c,dt=fn()
            if c in (200,201): lat.append(dt)
        if lat: repeat_means.append(statistics.mean(lat))
        rss_load.append(rss_mib())
    if repeat_means:
        allm=repeat_means
        results[label]=(statistics.mean(allm), min(allm), max(allm))

peak_rss=max([r for r in rss_load if r==r] or [idle_rss])
print(f"\n{'action':<34}{'avg ms':>10}{'best':>9}{'worst':>9}")
print("-"*62)
for label,(avg,lo,hi) in results.items():
    print(f"{label:<34}{avg:>10.2f}{lo:>9.2f}{hi:>9.2f}")

print("\n== memory footprint (app container RSS) ==")
print(f"idle (5-sample avg):        {idle_rss:6.1f} MiB")
print(f"under query load (peak):    {peak_rss:6.1f} MiB")
print(f"delta serving {N_ROWS}-row base queries: {peak_rss-idle_rss:+.1f} MiB")

print("\n== full-stack RSS (idle) ==")
for c in [APP,DBC,"wiki-docmost-test-wiki-docmost-redis-1","wiki-docmost-test-wiki-docmost-gotenberg-1"]:
    out=subprocess.run(["docker","stats","--no-stream","--format","{{.MemUsage}}",c],capture_output=True,text=True).stdout.strip()
    print(f"  {c.replace('wiki-docmost-test-wiki-docmost-','').replace('-1',''):<12}: {out.split('/')[0].strip()}")

# machine-readable dump for the README author
with open("/tmp/claude-1000/-home-main-src-Metabase-HardConvert/144a2b03-50fb-4dc9-975d-feaa2e757b42/scratchpad/bench_results.json","w") as f:
    json.dump({"idle_rss_mib":round(idle_rss,1),"peak_rss_mib":round(peak_rss,1),
               "n_rows":N_ROWS,"repeats":REPEATS,"iters":ITERS,
               "actions":{k:{"avg_ms":round(v[0],2),"best_ms":round(v[1],2),"worst_ms":round(v[2],2)} for k,v in results.items()}},f,indent=2)
print("\nwrote bench_results.json")
