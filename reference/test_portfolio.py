import subprocess,openpyxl,pytest,re
from data import *; from rules import judge
subprocess.run(["python3","build.py"],check=True)
subprocess.run(["soffice","--headless","--convert-to","xlsx","--outdir","calc","portfolio.xlsx"],check=True,capture_output=True)
wb=openpyxl.load_workbook("calc/portfolio.xlsx",data_only=True);Z=wb["總覽"];T=wb["WBS任務"]
row={Z.cell(r,1).value:[c.value for c in Z[r]] for r in range(5,13)}
@pytest.mark.parametrize("p",P,ids=lambda p:p[0]+p[12])
def test_light(p):
    x=row[p[0]];j=judge(p)
    assert x[2]==p[11]==j[0]; assert x[5]==pytest.approx(j[3]); assert x[6]==pytest.approx(j[4])
    m={"里程碑":"里程碑延誤","落後":"進度落後","卡住":"延誤任務卡住後續","超支":"預估超支","沒更新":"太久沒更新","不全":"資料不全","逾期":"有任務逾期"}
    assert set(filter(None,(x[3] or"").split("、")))=={m[k] for k in j[1]+j[2]}
def test_reminders():
    assert {k for k,x in row.items() if "矛盾" in(x[4]or"")}=={"P06"}
    assert {k for k,x in row.items() if "停滯" in(x[4]or"")}=={"P02"}
    assert {k for k,x in row.items() if "待更新" in(x[4]or"")}=={"P03","P05"}
def test_no_errors():
    for ws in wb:
        for r in ws.iter_rows():
            for c in r: assert not(isinstance(c.value,str) and (c.value.startswith("#") or c.value=="查無此任務")),(ws.title,c.coordinate,c.value)
def test_structure():
    for p in P:
        ts=[t for t in W[p[0]] if t["t"]!="彙總"];ids={t["w"]:t for t in ts}
        assert sum(t["wt"] for t in ts)>0
        for t in ts:
            assert t["s"]%7 not in(4,5) and t["e"]%7 not in(4,5) and p[4]<=t["s"]<=t["e"]<=p[5]
            for q in t["pre"]: assert ids[q]["e"]<=t["s"],(p[0],t["w"])
def test_parent():
    d={r[0].value:r[3].value for r in T.iter_rows(min_row=2)}
    assert d["P06-2.1"]==pytest.approx((18*.7+12*.65)/30)
