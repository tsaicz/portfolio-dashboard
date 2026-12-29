# 獨立於試算表公式的規則實作，用來交叉驗證
from data import *
def judge(p):
    L=[t for t in W[p[0]] if t["t"]!="彙總"]; pct={t["w"]:(t["h"] or [0])[-1] for t in L}
    plan=lambda t:max(0,min(1,(1-t["s"])/(t["e"]-t["s"]+1)))
    tw=sum(t["wt"] for t in L); pl=sum(t["wt"]*plan(t) for t in L)/tw; ac=sum(t["wt"]*pct[t["w"]] for t in L)/tw
    od={t["w"]:-t["e"] if pct[t["w"]]<1 and t["e"]<0 else 0 for t in L}
    red=[];y=[]
    if any(t["t"]=="里程碑" and od[t["w"]]>7 for t in L): red.append("里程碑")
    if pl-ac>=.15: red.append("落後")
    elif pl-ac>=.05: y.append("落後")
    if any(od[t["w"]]>0 and any(t["w"] in u["pre"] and pct[u["w"]]<1 for u in L) for t in L): red.append("卡住")
    if p[6] and p[8]/p[6]>=1.1: red.append("超支")
    elif p[6] and p[8]>p[6]: y.append("超支")
    if -p[10]>14: y.append("沒更新")
    if None in (p[3],p[6],p[8],p[9]): y.append("不全")
    if not red and any(od.values()): y.append("逾期")
    return ("紅" if red else "黃" if y else "綠"),red,y,pl,ac
if __name__=="__main__":
    for p in P: print(p[0],p[11],*judge(p))
    print(len(logs()),sum(map(len,W.values())))
