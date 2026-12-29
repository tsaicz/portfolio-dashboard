from openpyxl import Workbook
from openpyxl.styles import *
from openpyxl.formatting.rule import FormulaRule
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter as CL
import datetime,sys
from data import *
wb=Workbook(); Z=wb.active; Z.title="總覽"
P_,T,G_,K,C=[wb.create_sheet(n) for n in("專案","WBS任務","每週進度","風險","設定")]
HF=PatternFill("solid",fgColor="1F3A5F"); INP=Font(color="1F4FBF")
RED,YEL,GRN="F8C9C4","FCE8A6","CDE8CF"
def head(ws,r,hs,ws_):
    for i,(h,w) in enumerate(zip(hs,ws_),1):
        c=ws.cell(r,i,h); c.font=Font(bold=True,color="FFFFFF"); c.fill=HF; c.alignment=Alignment(horizontal="center",vertical="center",wrap_text=True)
        ws.column_dimensions[CL(i)].width=w
    ws.freeze_panes=ws.cell(r+1,3)
B="設定!$B$3"
def day(o): return f"={B}{o:+d}" if o else f"={B}"
# 設定
C["A1"]="設定（藍字可以修改，燈號會跟著重算）"; C["A1"].font=Font(bold=True,size=14)
S_=[("基準日（視為今天）",datetime.date(2026,12,29),"往後或往前移 7 的倍數，所有虛構日期會一起移動"),
("里程碑延誤紅燈（天）",7,"延誤超過這個天數判紅燈"),("進度落後紅燈",.15,"預計減實際，達到就判紅燈"),("進度落後黃燈",.05,"預計減實際，達到就判黃燈"),
("超支紅燈",.10,"預估完工花費比預算多出這個比例，判紅燈"),("待更新（天）",7,"超過就提醒，不影響燈號"),("過期未更新（天）",14,"超過就不能是綠燈"),
("開發者與PJM差距提醒",.20,"兩人填的進度相差超過就提醒")]
for i,(a,b,c) in enumerate(S_,3):
    C.cell(i,1,a);x=C.cell(i,2,b);x.font=INP;C.cell(i,3,c)
    x.number_format="yyyy-mm-dd" if i==3 else "0%" if isinstance(b,float) else "0"
C["A13"]="進度起點";C["B13"]="目前階段";C["C13"]="代表現在在做什麼"
for c in C[13]: c.font=Font(bold=True,color="FFFFFF");c.fill=HF
for i,r in enumerate([(0,"未開始","還沒開始"),(.0001,"剛啟動","1–25%：釐清需求、準備、設計"),(.2501,"製作中","26–50%：主要內容正在做"),(.5001,"大致成形","51–75%：主要內容完成，正在補齊與整合"),(.7501,"收尾","76–99%：測試、審查、修正"),(1,"完成","100%：驗收通過")],14):
    for j,v in enumerate(r,1): C.cell(i,j,v).font=INP
    C.cell(i,1).number_format="0%"
for k,w in zip("ABC",(26,14,52)): C.column_dimensions[k].width=w
# 專案
head(P_,1,["專案編號","專案名稱","負責人PJM","PJM回報狀態","預算","已花費","預估完工花費","計畫開始","計畫完成","部門"],[10,24,12,14,13,13,15,13,13,10])
for i,p in enumerate(P,2):
    for j,v in enumerate([p[0],p[1],p[3],p[9],p[6],p[7],p[8],day(p[4]),day(p[5]),p[2]],1):
        c=P_.cell(i,j,v); c.number_format={5:"#,##0",6:"#,##0",7:"#,##0",8:"yyyy-mm-dd",9:"yyyy-mm-dd"}.get(j,"General")
        if j<8: c.font=INP
v=DataValidation(type="list",formula1='"正常,有風險,延誤"',allow_blank=True);P_.add_data_validation(v);v.add("D2:D9")
# WBS
head(T,1,["任務代碼","任務名稱","類型","完成%","目前階段","提醒","計畫開始","計畫完成","任務負責人","權重","前置任務1","前置任務2","實際開始","實際完成","專案編號","WBS編號","預計進度","逾期天數","卡住的後續任務數","加權實際","加權預計"],[12,26,9,9,11,10,13,13,12,8,12,12,13,13,10,10,10,10,12,10,10])
n=sum(map(len,W.values()));e=n+1
LD,LK,LE="每週進度!$A$2:$A$1000","每週進度!$B$2:$B$1000","每週進度!$E$2:$E$1000"
r=2
for p in P:
    ts=W[p[0]]; r0=r
    for k,t in enumerate(ts):
        code=f"{p[0]}-{t['w']}"; par=t["t"]=="彙總"
        T.cell(r,1,code);T.cell(r,2,t["n"]);T.cell(r,3,t["t"]);T.cell(r,15,p[0]);x=T.cell(r,16,"" + t["w"]);x.number_format="@"
        depth=t["w"].count("."); T.cell(r,2).alignment=Alignment(indent=depth*2)
        if par:
            last=max(j for j,u in enumerate(ts) if u["w"].startswith(t["w"]+"."))+r0
            T.cell(r,4,f'=SUMIFS($T$2:$T${e},$A$2:$A${e},A{r}&".*")/SUMIFS($J$2:$J${e},$A$2:$A${e},A{r}&".*")')
            T.cell(r,7,f"=MIN(G{r+1}:G{last})");T.cell(r,8,f"=MAX(H{r+1}:H{last})")
            T.cell(r,17,f'=SUMIFS($U$2:$U${e},$A$2:$A${e},A{r}&".*")/SUMIFS($J$2:$J${e},$A$2:$A${e},A{r}&".*")')
            for c in T[r]: c.font=Font(bold=True); c.fill=PatternFill("solid",fgColor="E8EDF4")
        else:
            T.cell(r,4,f'=SUMIFS({LE},{LK},A{r},{LD},_xlfn.MAXIFS({LD},{LK},A{r},{LE},">=0"))')
            T.cell(r,6,f'=IF(AND(D{r}>0,D{r}<1,COUNTIFS({LK},A{r},{LE},D{r},{LD},">="&(_xlfn.MAXIFS({LD},{LK},A{r})-14))>=3),"停滯",IF(R{r}>0,"逾期",""))')
            T.cell(r,7,day(t["s"]));T.cell(r,8,day(t["e"]));T.cell(r,9,t["o"]);T.cell(r,10,t["wt"])
            for j,q in enumerate(t["pre"]): T.cell(r,11+j,f"{p[0]}-{q}")
            if t["h"]: T.cell(r,13,day(t["s"]))
            if t["done"] is not None: T.cell(r,14,day(t["done"]))
            T.cell(r,17,f"=MAX(0,MIN(1,({B}-G{r}+1)/(H{r}-G{r}+1)))")
            T.cell(r,18,f"=IF(AND(D{r}<1,H{r}<{B}),{B}-H{r},0)")
            T.cell(r,19,f'=IF(R{r}>0,COUNTIFS($K$2:$K${e},A{r},$D$2:$D${e},"<1")+COUNTIFS($L$2:$L${e},A{r},$D$2:$D${e},"<1"),0)')
            T.cell(r,20,f"=J{r}*D{r}");T.cell(r,21,f"=J{r}*Q{r}")
            for j in (2,9,10,11,12): T.cell(r,j).font=INP
        T.cell(r,5,f"=LOOKUP(D{r},設定!$A$14:$A$19,設定!$B$14:$B$19)")
        for j in (7,8,13,14):T.cell(r,j).number_format="yyyy-mm-dd"
        for j in (4,17):T.cell(r,j).number_format="0%"
        for j in (20,21):T.cell(r,j).number_format="0.0"
        r+=1
cf=lambda ws,rg,f,c:ws.conditional_formatting.add(rg,FormulaRule(formula=[f],fill=PatternFill("solid",bgColor=c,fgColor=c)))
cf(T,f"F2:F{e}",'$F2="逾期"',RED);cf(T,f"F2:F{e}",'$F2="停滯"',YEL)
# 每週進度
head(G_,1,["更新日","任務代碼","任務名稱","開發者填報","PJM確認","PJM調整原因","提醒"],[13,12,24,12,12,38,16])
for i,(d,pp,w,nm,dv,pv,why) in enumerate(logs(),2):
    for j,v in enumerate([day(d),f"{pp}-{w}",f'=IFERROR(INDEX(WBS任務!$B$2:$B${e},MATCH(B{i},WBS任務!$A$2:$A${e},0)),"查無此任務")',dv,pv,why,f'=IF(ABS(D{i}-E{i})>設定!$B$10,"認知差距大","")'],1):
        c=G_.cell(i,j,v)
        if j in(2,4,5,6):c.font=INP
        c.number_format="yyyy-mm-dd" if j==1 else "0%" if j in(4,5) else "General"
cf(G_,"G2:G200",'$G2="認知差距大"',YEL)
v=DataValidation(type="decimal",operator="between",formula1="0",formula2="1");G_.add_data_validation(v);v.add("D2:E1000")
# 風險
head(K,1,["風險編號","專案編號","風險說明","嚴重度","狀態","因應方式"],[10,10,38,9,10,42])
for i,x in enumerate(R,2):
    for j,v in enumerate([f"R{i-1:02d}",*x],1):K.cell(i,j,v).font=INP
for s,rg in(('"高,中,低"',"D2:D100"),('"未解決,處理中,已關閉"',"E2:E100")):
    v=DataValidation(type="list",formula1=s);K.add_data_validation(v);v.add(rg)
cf(K,"D2:D100",'$D2="高"',RED)
# 總覽
Z["A1"]="專案組合燈號總覽（全部為虛構資料）";Z["A1"].font=Font(bold=True,size=14)
Z["A2"]="基準日";Z["B2"]="="+B;Z["B2"].number_format="yyyy-mm-dd";Z["B2"].alignment=Alignment(horizontal="left")
head(Z,4,["專案編號","專案名稱","系統燈號","判定原因","提醒","預計進度","實際進度","落後","PJM回報","負責人PJM","最後更新","預估超支","測試情境","預期燈號","核對"],[10,24,10,34,24,10,10,9,11,12,13,10,22,10,8])
W_=lambda c:f"WBS任務!${c}$2:${c}${e}"
for i,p in enumerate(P):
    r=5+i;q=2+i;a=f"{W_('O')},A{r}"
    ms=f'COUNTIFS({a},{W_("C")},"里程碑",{W_("R")},">"&設定!$B$4)>0'; bl=f'COUNTIFS({a},{W_("S")},">0")>0'
    od=f'COUNTIFS({a},{W_("R")},">0")>0'; h=f"ROUND(H{r},6)";l=f'ROUND(N(L{r}),6)'
    miss=f"COUNTBLANK(專案!C{q}:E{q})+COUNTBLANK(專案!G{q})>0"; stale=f"{B}-K{r}>設定!$B$9"
    red=f"OR({ms},{h}>=設定!$B$5,{bl},{l}>=設定!$B$7)"
    yel=f"OR({h}>=設定!$B$6,{l}>0,{stale},{miss},{od})"
    reasons=[f'IF({ms},"里程碑延誤","")',f'IF({h}>=設定!$B$6,"進度落後","")',f'IF({bl},"延誤任務卡住後續","")',f'IF({l}>0,"預估超支","")',f'IF({stale},"太久沒更新","")',f'IF({miss},"資料不全","")',f'IF(AND({od},NOT({ms}),NOT({bl})),"有任務逾期","")']
    vals=[p[0],f"=專案!B{q}",f'=IF({red},"紅",IF({yel},"黃","綠"))',f'=_xlfn.TEXTJOIN("、",TRUE,{",".join(reasons)})',
     f'=_xlfn.TEXTJOIN("、",TRUE,IF(AND(專案!D{q}="正常",C{r}="紅"),"回報與數字矛盾",""),IF({B}-K{r}>設定!$B$8,"待更新",""),IF(COUNTIFS({a},{W_("F")},"停滯")>0,"有任務停滯",""))',
     f'=SUMIFS({W_("U")},{a})/SUMIFS({W_("J")},{a})',f'=SUMIFS({W_("T")},{a})/SUMIFS({W_("J")},{a})',f"=F{r}-G{r}",
     f'=IF(專案!D{q}="","未填",專案!D{q})',f"=專案!C{q}",f'=_xlfn.MAXIFS({LD},{LK},A{r}&"-*")',f'=IF(COUNT(專案!E{q},專案!G{q})<2,"",專案!G{q}/專案!E{q}-1)',p[12],p[11],f'=IF(C{r}=N{r},"符合","不符")']
    for j,v in enumerate(vals,1):
        c=Z.cell(r,j,v);c.number_format={6:"0%",7:"0%",8:"0%",11:"yyyy-mm-dd",12:"0%"}.get(j,"General")
        c.alignment=Alignment(horizontal="center" if j in(3,9,14,15) else None,vertical="center",wrap_text=j in(4,5))
for t,c in(("紅",RED),("黃",YEL),("綠",GRN)):
    cf(Z,"C5:C12",f'$C5="{t}"',c)
wb.save("portfolio.xlsx")
