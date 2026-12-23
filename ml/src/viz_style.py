"""Shared chart style (validated categorical palette, recessive axes)."""
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

SURFACE = "#ffffff"
TEXT = "#191919"
TEXT2 = "#666666"
GRID = "#e6e6e6"
SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
SEQ_BLUES = ["#f3f8fe", "#cfe2fa", "#9cc4f3", "#5fa0ea", "#257de0", "#1a5aa6", "#103a6d"]
DIVERGING = ("#257de0", "#f2f2f2", "#ec4647")


def setup():
    plt.rcParams.update({
        "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
        "axes.edgecolor": GRID, "axes.labelcolor": TEXT2, "xtick.color": TEXT2, "ytick.color": TEXT2,
        "text.color": TEXT, "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8,
        "axes.spines.top": False, "axes.spines.right": False, "axes.spines.left": False,
        "font.size": 10, "axes.titlesize": 13, "axes.titleweight": "bold", "axes.titlelocation": "left",
        "axes.titlepad": 24, "figure.dpi": 110, "savefig.dpi": 150, "savefig.bbox": "tight",
    })


def subtitle(ax, text):
    ax.text(0, 1.015, text, transform=ax.transAxes, color=TEXT2, fontsize=9, va="bottom")
