import json, numpy as np
D=json.load(open("datos.json")); ESC=D["escenarios"]; FL=D["flujo"]; EN=D["ensambles"]; H1=D["host_W1"]; H5=D["host_W5"]
P=D["prevalencia"]; f=lambda x:f"{x:.3f}"
ok=lambda c,m: print(("OK  " if c else "FALLA"), m)
ind=("logreg","random_forest","hist_gb","xgboost"); arb=ind[1:]
# 4.2
ok(all(FL[m]["per_esc_mean"][i]>P[str(e)] for m in ind for i,e in enumerate(ESC)), "todos > Dummy en 12 escenarios")
nueve=[1,2,3,4,5,6,9,11,13]
print("min arboles en nueve:", min(FL[m]["per_esc_mean"][ESC.index(e)] for m in arb for e in nueve), " min LR:", min(FL["logreg"]["per_esc_mean"][ESC.index(e)] for e in nueve))
for e in (7,8,12):
    v=[FL[m]["per_esc_mean"][ESC.index(e)] for m in ind]; print("esc",e,"rango",f(min(v)),f(max(v)), {m:f(FL[m]["per_esc_mean"][ESC.index(e)]) for m in ind})
print("max sd esc indiv:", {m:f(FL[m]["max_sd_esc"]) for m in ind})
print("medias:", {m:(f(FL[m]["pr_mean"]),f(FL[m]["pr_sd_seeds"]),f(FL[m]["pr_median"])) for m in ind})
print("rango4", D["rango4"]); print("friedman4", D["friedman4"])
print("ensambles:", {m:(f(EN[m]["pr_mean"]),f(EN[m]["pr_sd_seeds"]),f(EN[m]["pr_worst"]),EN[m]["pr_worst_esc"],f(EN[m]["max_sd_esc"]),f(EN[m]["bacc"]),f(EN[m]["precision"]),f(EN[m]["recall"])) for m in EN})
print("indiv extra:", {m:(f(FL[m]["bacc"]),f(FL[m]["precision"]),f(FL[m]["recall"]),f(FL[m]["pr_worst"])) for m in ind})
for m in EN: print("dif vs RF/HGB (puntos)", m, round(100*(EN[m]["pr_mean"]-FL["random_forest"]["pr_mean"]),2), round(100*(EN[m]["pr_mean"]-FL["hist_gb"]["pr_mean"]),2))
for e in (7,12): print("esc",e,"ensambles",{m:f(EN[m]["per_esc_mean"][ESC.index(e)]) for m in EN}, "HGB",f(FL["hist_gb"]["per_esc_mean"][ESC.index(e)]),"LR",f(FL["logreg"]["per_esc_mean"][ESC.index(e)]))
# host
E="LR+RF+HGB"
print("host ens:", f(EN[E]["pr_mean"]),f(EN[E]["pr_sd_seeds"]), "W1",f(H1[E]["pr_mean"]),f(H1[E]["pr_sd_seeds"]), "W5",f(H5[E]["pr_mean"]),f(H5[E]["pr_sd_seeds"]), "worst", f(EN[E]["pr_worst"]),f(H1[E]["pr_worst"]),f(H5[E]["pr_worst"]))
for e in (7,12,8,11,4):
    i=ESC.index(e); print("esc",e,"ens flujo/W1/W5", f(EN[E]["per_esc_mean"][i]),f(H1[E]["per_esc_mean"][i]),f(H5[E]["per_esc_mean"][i]))
print("LR W5 vs flujo", f(H5["logreg"]["pr_mean"]), f(FL["logreg"]["pr_mean"]))
print("host_vs_flujo W5 rf / ens", D["host_vs_flujo"]["W5 random_forest"], D["host_vs_flujo"]["W5 LR+RF+HGB"])
for r in D["intervalos"]["diferencias"]+D["intervalos"]["pares_modelos"]:
    if "random_forest" in r["comparacion"] or "LR+RF+HGB" in r["comparacion"] or "host" in r["comparacion"]: print(r["comparacion"], round(r["dif"],3), [round(x,3) for x in r["ic"]], round(r["p"],3), round(r["p_holm"],3))
# pureza
cb=json.load(open("../../validacion-externa/comprobacion_background_11.json"))
d=[abs(r["pr_ventana_pura"]-r["pr_ventana_real"]) for r in cb]; print("pureza max", max(d), "min", min(d), len(d), sorted(set(r["held_out"] for r in cb)), sorted(set(r["model"] for r in cb)))
print("flujo vs pura (efecto host):", [ (r["held_out"],r["model"],round(r["pr_ventana_pura"],3),round(r["pr_ventana_real"],3)) for r in cb if r["held_out"]==7 and r["model"]=="random_forest"])
# fondo
fo=D["fondo"]
print("alertas/100k", min(r["alertas_por_100k"] for r in fo), max(r["alertas_por_100k"] for r in fo), "fpr_bg", min(r["fpr_background"] for r in fo), max(r["fpr_background"] for r in fo))
print("prec", min(r["precision_realista"] for r in fo), max(r["precision_realista"] for r in fo), "recall", min(r["recall"] for r in fo), max(r["recall"] for r in fo))
print("pr real", min(r["pr_auc_realista"] for r in fo), max(r["pr_auc_realista"] for r in fo), "pr etiq", min(r["pr_auc_solo_etiquetados"] for r in fo), max(r["pr_auc_solo_etiquetados"] for r in fo))
print("prev completo", sorted(set((r["held_out"],round(100*r["prevalencia"],2)) for r in fo)))
print("esc3:", [(r["model"],round(r["pr_auc_realista"],3)) for r in fo if r["held_out"]==3])
print("modelos en fondo", sorted(set(r["model"] for r in fo)))
# CIC
cf={r["model"]:r for r in D["cic_flow"]}; ch={r["model"]:r for r in D["cic_host"]}
for nm,c in (("flow",cf),("host",ch)): print(nm,{m:(round(c[m]["pr_auc"],4),round(c[m]["roc_auc"],3),round(100*c[m]["fpr"],2),round(c[m]["recall"],2),round(c[m]["precision"],4),c[m]["umbral"]) for m in c})
# nuevas metricas reconstruidas, tiempos y host W=5 / W=1
ok(all(v == 0 for v in D["recon_max_fp_diff"].values()), "reconstruccion matriz de confusion 0 discrepancias")
ok(f(D["rl_f1_from_means"]) == "0.805" and f(FL["logreg"]["f1"]) == "0.776", "RL F1 por corrida 0.776 vs medias 0.805")
ok(f(EN["LR+RF+HGB"]["f1"]) == "0.810" and f(EN["LR+RF+HGB"]["mcc"]) == "0.744" and f(EN["LR+RF+HGB"]["fpr"]) == "0.100", "RL+RF+HGB F1/MCC/TFP")
ok(round(FL["xgboost"]["secs_mean"]) == 43 and round(FL["logreg"]["secs_mean"]) == 59 and round(FL["random_forest"]["secs_mean"]) == 240 and round(FL["hist_gb"]["secs_mean"]) == 267, "tiempos medios base")
ok(round(FL["hist_gb"]["secs_median"]) == 176 and round(FL["hist_gb"]["secs_sd"]) == 301 and round(FL["hist_gb"]["secs_max"]) == 1464, "HGB mediana/DE/max")
ok(round(D["secs_total_flujo_h"], 1) == 10.1, "total horas flujo 10.1")
ok(round(EN["RF+HGB"]["secs_est"]) == 56 and round(EN["LR+RF+HGB"]["secs_est"]) == 63 and round(EN["RF+HGB+XGB"]["secs_est"]) == 61 and round(EN["los 4"]["secs_est"]) == 68, "tiempos estimados ensambles")
ok(f(H5["LR+RF+HGB"]["f1"]) == "0.881" and f(H5["LR+RF+HGB"]["mcc"]) == "0.851" and f(H1["LR+RF+HGB"]["f1"]) == "0.932" and f(H1["LR+RF+HGB"]["mcc"]) == "0.895", "host W=5 vs W=1 F1/MCC")
print("sd_seeds_flujo_ens:", {k: round(v, 3) for k, v in D["sd_seeds_flujo_ens"].items()})
