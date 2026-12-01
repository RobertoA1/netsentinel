"""Recalcula desde los JSON crudos todas las cifras del articulo J.UCS (no se copian de la ficha). Salida: datos.json."""
import itertools, json, math, os, numpy as np
try:
    from scipy import stats
except ModuleNotFoundError:
    stats = None

V = "/home/robertoa1/Datos/proyectos/software-s12/docs/validacion-externa/"
SEEDS = [11, 22, 33, 44, 55]
FAM = {1: "Neris", 2: "Neris", 3: "Rbot", 4: "Rbot", 5: "Virut", 6: "Menti", 7: "Sogou", 8: "Murlo", 9: "Neris", 11: "Rbot", 12: "NSIS.ay", 13: "Virut"}
ESC = sorted(FAM)
ENS_MEMBERS = {
    "RF+HGB": ("random_forest", "hist_gb"),
    "LR+RF+HGB": ("logreg", "random_forest", "hist_gb"),
    "RF+HGB+XGB": ("random_forest", "hist_gb", "xgboost"),
    "los 4": ("logreg", "random_forest", "hist_gb", "xgboost"),
}

flow = [o for s in SEEDS for o in json.load(open(f"{V}multi_anidado_crudas_{s}.json"))]
ens = [o for s in SEEDS for o in json.load(open(f"{V}ensambles_{s}.json"))]
hyb = [o for s in SEEDS for o in json.load(open(f"{V}hibrido_{s}.json"))]
assert len(flow) == 300 and len(ens) == 240, (len(flow), len(ens)); print("hibrido filas", len(hyb))

# Reconstruccion exacta de la matriz de confusion por corrida (F1, MCC, TFP) verificada por dos rutas independientes para FP
counts = {}
for o in flow:
    if o["model"] == "dummy":
        p = int(o["n_pos_test"])
        n_tot = round(p / o["prevalence"])
        counts[(o["seed"], o["held_out"])] = (p, n_tot - p)

def enrich_confusion(rows):
    max_fp_diff = 0
    for o in rows:
        P, N = counts[(o["seed"], o["held_out"])]
        rec, prec, bacc = float(o["recall"]), float(o["precision"]), float(o["balanced_acc"])
        spec = 2.0 * bacc - rec
        fpr = 1.0 - spec
        tp = round(rec * P)
        fn = P - tp
        fp_bacc = round(fpr * N)
        tn = N - fp_bacc
        if prec > 0.0 and tp > 0:
            fp_prec = round(tp * (1.0 / prec - 1.0))
            max_fp_diff = max(max_fp_diff, abs(fp_bacc - fp_prec))
        f1 = (2.0 * rec * prec / (rec + prec)) if (rec + prec) > 0.0 else 0.0
        denom = math.sqrt((tp + fp_bacc) * (tp + fn) * (tn + fp_bacc) * (tn + fn))
        mcc = ((tp * tn - fp_bacc * fn) / denom) if denom > 0.0 else 0.0
        o["f1"] = float(f1)
        o["mcc"] = float(mcc)
        o["fpr"] = float(fpr)
    return int(max_fp_diff)

recon_diff = {"flow": enrich_confusion(flow), "ensambles": enrich_confusion(ens), "hibrido": enrich_confusion(hyb)}
assert all(v == 0 for v in recon_diff.values()), recon_diff

METRICS = ("pr_auc", "roc_auc", "recall", "precision", "balanced_acc", "f1", "mcc", "fpr")
def table(rows, model_key="model", filt=lambda o: True):
    """-> {modelo: {metrica: array [seed, escenario]}}"""
    out = {}
    for o in rows:
        if not filt(o): continue
        d = out.setdefault(o[model_key], {})
        for m in METRICS:
            d.setdefault(m, {}).setdefault(o["seed"], {})[o["held_out"]] = o[m]
        if "secs" in o:
            d.setdefault("secs", {}).setdefault(o["seed"], {})[o["held_out"]] = o["secs"]
    res = {}
    for mod, d in out.items():
        res[mod] = {m: np.array([[d[m][s][e] for e in ESC] for s in SEEDS], dtype=float) for m in d}
    return res

F = table(flow); E = table(ens); H1 = table(hyb, filt=lambda o: o["W"] == 1.0); H5 = table(hyb, filt=lambda o: o["W"] == 5.0)
def summ(t):
    pr = t["pr_auc"]; per_seed = np.nanmean(pr, axis=1); per_esc = np.nanmean(pr, axis=0)
    sd_seeds = {m: float(np.nanmean(t[m], axis=1).std(ddof=1)) for m in METRICS}
    res = {"pr_mean": float(per_seed.mean()), "pr_sd_seeds": float(per_seed.std(ddof=1)), "pr_median": float(np.median(per_esc)), "pr_worst": float(per_esc.min()),
           "pr_worst_esc": int(ESC[int(per_esc.argmin())]), "roc": float(np.nanmean(t["roc_auc"], axis=1).mean()), "recall": float(np.nanmean(t["recall"], axis=1).mean()),
           "precision": float(np.nanmean(t["precision"], axis=1).mean()), "bacc": float(np.nanmean(t["balanced_acc"], axis=1).mean()),
           "f1": float(np.nanmean(t["f1"], axis=1).mean()), "mcc": float(np.nanmean(t["mcc"], axis=1).mean()), "fpr": float(np.nanmean(t["fpr"], axis=1).mean()),
           "sd_seeds": sd_seeds,
           "per_esc_mean": per_esc.tolist(), "per_esc_sd": pr.std(axis=0, ddof=1).tolist(), "max_sd_esc": float(pr.std(axis=0, ddof=1).max())}
    if "secs" in t:
        sc = t["secs"].ravel()
        res.update({"secs_mean": float(sc.mean()), "secs_median": float(np.median(sc)), "secs_sd": float(sc.std(ddof=1)),
                    "secs_max": float(sc.max()), "secs_sum_h": float(sc.sum() / 3600.0)})
    return res

prev_D = json.load(open("datos.json")) if os.path.exists("datos.json") else {}
D = {"escenarios": ESC, "familia": FAM}
D["flujo"] = {m: summ(F[m]) for m in F}; D["ensambles"] = {m: summ(E[m]) for m in E}
for m, members in ENS_MEMBERS.items():
    D["ensambles"][m]["secs_est"] = float(sum(D["flujo"][b]["secs_mean"] for b in members) * (5.0 / 45.0))
D["host_W1"] = {m: summ(H1[m]) for m in H1}; D["host_W5"] = {m: summ(H5[m]) for m in H5}
D["recon_max_fp_diff"] = recon_diff
_lr_r, _lr_p = D["flujo"]["logreg"]["recall"], D["flujo"]["logreg"]["precision"]
D["rl_f1_from_means"] = float(2.0 * _lr_r * _lr_p / (_lr_r + _lr_p))
_sds_all = [D[blk][m]["sd_seeds"][k] for blk in ("flujo", "ensambles") for m in D[blk] if m != "dummy" for k in METRICS]
_sds_nofpr = [D[blk][m]["sd_seeds"][k] for blk in ("flujo", "ensambles") for m in D[blk] if m != "dummy" for k in METRICS if k != "fpr"]
D["sd_seeds_flujo_ens"] = {"min": float(min(_sds_all)), "max": float(max(_sds_all)), "max_sin_tfp": float(max(_sds_nofpr))}

# prevalencia (Dummy)
D["prevalencia"] = {int(e): float(F["dummy"]["pr_auc"][0, i]) for i, e in enumerate(ESC)}
base = ["logreg", "random_forest", "hist_gb", "xgboost"]
if stats is not None:
    def ranks(models):
        M = np.array([np.nanmean({**F, **E}[m]["pr_auc"], axis=0) for m in models]); R = np.array([stats.rankdata(-M[:, j]) for j in range(M.shape[1])]); return dict(zip(models, R.mean(axis=0).tolist())), M
    r4, M4 = ranks(base); D["rango4"] = r4
    fr = stats.friedmanchisquare(*M4); D["friedman4"] = {"chi2": float(fr.statistic), "p": float(fr.pvalue)}
    raw = []
    for a, b in itertools.combinations(range(4), 2):
        w = stats.wilcoxon(M4[a], M4[b]); raw.append((base[a], base[b], float(w.pvalue)))
    ps = np.array([p for *_, p in raw]); order = np.argsort(ps); holm = np.empty(len(ps)); run = 0
    for rank_i, idx in enumerate(order):
        run = max(run, (len(ps) - rank_i) * ps[idx]); holm[idx] = min(1, run)
    D["wilcoxon4"] = [{"a": a, "b": b, "p": p, "p_holm": float(holm[i])} for i, (a, b, p) in enumerate(raw)]
    all8 = base + ["RF+HGB", "LR+RF+HGB", "RF+HGB+XGB", "los 4"]
    r8, M8 = ranks(all8); D["rango8"] = r8
    D["friedman8"] = {"chi2": float(stats.friedmanchisquare(*M8).statistic), "p": float(stats.friedmanchisquare(*M8).pvalue)}
    ensw = {}
    for e in ["RF+HGB", "LR+RF+HGB", "RF+HGB+XGB", "los 4"]:
        for b in ("random_forest", "hist_gb"):
            ensw[f"{e} vs {b}"] = float(stats.wilcoxon(np.nanmean(E[e]["pr_auc"], 0), np.nanmean(F[b]["pr_auc"], 0)).pvalue)
    D["ens_vs_ind"] = ensw
    hw = {}
    for tag, H in (("W1", H1), ("W5", H5)):
        for m in H:
            a = np.nanmean(H[m]["pr_auc"], 0); b = np.nanmean(F[m]["pr_auc"] if m in F else E[m]["pr_auc"], 0)
            hw[f"{tag} {m}"] = {"dif": float((a - b).mean()), "p": float(stats.wilcoxon(a, b).pvalue)}
    D["host_vs_flujo"] = hw
else:
    for k in ("rango4", "friedman4", "wilcoxon4", "rango8", "friedman8", "ens_vs_ind", "host_vs_flujo"):
        assert k in prev_D, f"Falta {k} en datos.json y SciPy no esta disponible"
        D[k] = prev_D[k]

D["intervalos"] = json.load(open(V + "intervalos.json"))
D["fondo"] = json.load(open(V + "fondo_11_parcial.json"))
D["cic_flow"] = json.load(open(V + "cic_flow_11.json")); D["cic_host"] = json.load(open(V + "cic_host_11.json"))
D["comp_bg"] = json.load(open(V + "comprobacion_background_11.json"))
D["secs_total_flujo_h"] = float(sum(o["secs"] for o in flow) / 3600)
D["threshold_stats"] = {m: {"min": float(min(o["threshold"] for o in flow if o["model"] == m)), "max": float(max(o["threshold"] for o in flow if o["model"] == m))} for m in base}
json.dump(D, open("datos.json", "w"), indent=1)
for k in ("flujo", "ensambles", "host_W1", "host_W5"):
    print("==", k)
    for m, s in D[k].items():
        extra = f" t={s['secs_mean']:.1f}s ({s['secs_sum_h']:.2f}h)" if "secs_mean" in s else (f" t_est={s['secs_est']:.1f}s" if "secs_est" in s else "")
        print(f"{m:13s} PR {s['pr_mean']:.3f}±{s['pr_sd_seeds']:.3f} ROC {s['roc']:.3f} R {s['recall']:.3f} P {s['precision']:.3f} F1 {s['f1']:.3f} BA {s['bacc']:.3f} MCC {s['mcc']:.3f} TFP {s['fpr']:.3f}{extra}")
print("recon_max_fp_diff", recon_diff, "rl_f1_from_means", round(D["rl_f1_from_means"], 3), "sd_seeds_flujo_ens", D["sd_seeds_flujo_ens"])
print("secs total flujo (h)", round(D["secs_total_flujo_h"], 2))
