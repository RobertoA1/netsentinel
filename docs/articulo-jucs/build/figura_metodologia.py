"""Figura de resumen del flujo metodologico (Seccion 3 del articulo).
Cada bloque sale de una subseccion de 'Materiales y metodos'; la seccion se indica al final de la linea.
Uso: python figura_metodologia.py   (escribe ../figuras/fig_metodologia_con_pie.png y ../figuras/fig_metodologia.png)
Ancho 12,2 cm (4,8 in) = area de texto de la plantilla J.UCS."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Circle

plt.rcParams.update({"font.family": "Liberation Serif", "figure.dpi": 300, "savefig.dpi": 300})
OUT = "../figuras/"

# (titulo, descripcion en una linea con la seccion al final)
BLOQUES = [
    ("Datos CTU-13", "12 escenarios, cada uno submuestreado a un máximo de 2 500 flujos (Sección 3.1)"),
    ("Variables y preprocesamiento", "16 variables por flujo; preprocesamiento ajustado en cada pliegue (Sección 3.2)"),
    ("Modelos comparados", "Dummy, regresión logística, random forest, HGB y XGBoost (Sección 3.3)"),
    ("Validación anidada", "Un escenario fuera por vez; grupos internos; Optuna con 10 intentos (Secciones 3.4 a 3.7)"),
    ("Umbral y métricas", "Umbral de máxima exactitud balanceada; PR-AUC como métrica principal (Sección 3.8)"),
    ("Ensambles", "Cuatro ensambles por voto suave, sin repetir la búsqueda (Sección 3.9)"),
    ("Contexto del host", "23 variables por IP de origen en ventanas de 1 y 5 minutos (Sección 3.10)"),
    ("Background y CIC-IDS2017", "Background como Normal y prueba externa en CIC-IDS2017 (Secciones 3.11 y 3.12)"),
    ("Análisis estadístico", "Friedman, Wilcoxon con corrección de Holm e IC 95 % por bootstrap (Sección 3.13)"),
]
PIE = "Figura 1: Flujo metodológico de la investigación."

W, BH, GAP = 4.8, 0.42, 0.17         # ancho de la figura, alto de bloque, separacion (pulgadas)
X0, X1 = 0.52, 4.78                    # borde izquierdo y derecho de los bloques
FS_T, FS_D = 8.4, 7.2
GRIS_OSC, GRIS_CLARO = "#3A3A3A", "#F3F4F6"


def construir(con_pie):
    n = len(BLOQUES)
    alto_pie = 0.34 if con_pie else 0.0
    H = n * BH + (n - 1) * GAP + alto_pie + 0.04
    fig = plt.figure(figsize=(W, H))
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(0, H); ax.axis("off")
    rend = fig.canvas.get_renderer()
    disponible = X1 - (X0 + 0.14) - 0.08
    anchos = []
    for i, (tit, desc) in enumerate(BLOQUES):
        y_top = H - 0.02 - i * (BH + GAP)
        y0 = y_top - BH
        ax.add_patch(FancyBboxPatch((X0, y0), X1 - X0, BH, boxstyle="round,pad=0,rounding_size=0.05",
                                    fc=GRIS_CLARO, ec=GRIS_OSC, lw=0.8))
        ax.add_patch(Circle((0.25, y0 + BH / 2), 0.14, fc=GRIS_OSC, ec="none"))
        ax.text(0.25, y0 + BH / 2 - 0.005, str(i + 1), ha="center", va="center", color="white", fontsize=8.4, fontweight="bold")
        t1 = ax.text(X0 + 0.14, y0 + BH / 2 + 0.075, tit, ha="left", va="center", fontsize=FS_T, fontweight="bold")
        t2 = ax.text(X0 + 0.14, y0 + BH / 2 - 0.085, desc, ha="left", va="center", fontsize=FS_D)
        for t in (t1, t2):
            bb = t.get_window_extent(rend); anchos.append((bb.width / fig.dpi, tit))
            assert bb.width / fig.dpi <= disponible, f"texto desborda ({bb.width / fig.dpi:.2f} > {disponible:.2f} in): {t.get_text()}"
        if i < n - 1:
            xc = (X0 + X1) / 2
            ax.annotate("", xy=(xc, y0 - GAP + 0.005), xytext=(xc, y0 - 0.005),
                        arrowprops=dict(arrowstyle="-|>", lw=0.9, color=GRIS_OSC, shrinkA=0, shrinkB=0, mutation_scale=8))
    if con_pie:
        ax.text(W / 2, 0.02 + 0.09, PIE, ha="center", va="center", fontsize=8.4)
    return fig, max(a for a, _ in anchos), disponible


for con_pie, nombre in ((True, "fig_metodologia_con_pie.png"), (False, "fig_metodologia.png")):
    fig, maxw, disp = construir(con_pie)
    fig.savefig(OUT + nombre, bbox_inches="tight", pad_inches=0.03)
    plt.close(fig)
    print(nombre, f"ancho máximo de texto {maxw:.2f} in de {disp:.2f} in disponibles")
