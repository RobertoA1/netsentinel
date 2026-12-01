"""Convierte un subconjunto de LaTeX a OMML (ecuaciones nativas de Word), solo lo que usa el articulo.
Admite: \\frac{}{}, _ y ^ (solos o juntos, con o sin llaves), \\sum_{}^{}{cuerpo}, \\left( \\right) con ( ) [ ] \\{ \\} | \\|,
\\mathrm{texto} (vertical), \\text{texto}, \\hat{} y \\bar{}, \\limlow{base}{limite}, funciones (\\log, \\exp, \\min, \\max) y simbolos griegos.
Uso: omml("x_{i}^{2}") -> XML que va dentro de <m:oMath>."""
import re
from xml.sax.saxutils import escape

FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>'
SIMB = {r"\cdot": "·", r"\times": "×", r"\le": "≤", r"\ge": "≥", r"\approx": "≈", r"\in": "∈", r"\propto": "∝", r"\ldots": "…", r"\mid": "|",
        r"\chi": "χ", r"\theta": "θ", r"\sigma": "σ", r"\mu": "μ", r"\lambda": "λ", r"\gamma": "γ", r"\eta": "η", r"\tau": "τ", r"\phi": "φ", r"\Delta": "Δ",
        r"\{": "{", r"\}": "}", r"\,": " ", r"\;": " ", r"\ ": " ", r"\quad": " "}
FUNC = {r"\log": "log", r"\exp": "exp", r"\min": "mín", r"\max": "máx"}
DELIM = {"(": "(", ")": ")", "[": "[", "]": "]", r"\{": "{", r"\}": "}", "|": "|", r"\|": "‖"}


def R(t, sty=None):
    if sty == "nor": return f'<m:r><m:rPr><m:nor/></m:rPr><m:t xml:space="preserve">{escape(t)}</m:t></m:r>'
    pr = '<m:rPr><m:sty m:val="p"/></m:rPr>' if sty == "p" else ""
    return f'<m:r>{pr}{FONT}<m:t xml:space="preserve">{escape(t)}</m:t></m:r>'


def render(atoms):
    """Lista de atomos -> XML; junta los caracteres contiguos del mismo estilo en una sola corrida."""
    out, buf, sty = [], "", None
    def flush():
        nonlocal buf
        if buf: out.append(R(buf, sty)); buf = ""
    for a in atoms:
        if a[0] == "t":
            if buf and a[2] != sty: flush()
            sty = a[2]; buf += a[1]
        else:
            flush()
            if a[0] == "g": out.append(render(a[1]))
            elif a[0] == "fn": out.append(R(a[1], "nor"))
            else: out.append(a[1])
    flush()
    return "".join(out)


def E(tag, atoms): return f"<m:{tag}>{render(atoms)}</m:{tag}>"


class Parser:
    def __init__(self, s): self.s, self.i = s, 0
    def peek(self): return self.s[self.i] if self.i < len(self.s) else ""
    def cmd(self):
        m = re.match(r"\\([A-Za-z]+|.)", self.s[self.i:]); self.i += m.end(); return "\\" + m.group(1)
    def group(self):
        assert self.peek() == "{", f"se esperaba '{{' en: {self.s[self.i:self.i + 25]!r}"
        self.i += 1; atoms = self.seq("}"); assert self.peek() == "}", "llave sin cerrar"; self.i += 1; return atoms
    def raw_group(self):
        assert self.peek() == "{"; j = self.s.index("}", self.i); t = self.s[self.i + 1:j]; self.i = j + 1; return t
    def arg(self):
        if self.peek() == "{": return self.group()
        if self.peek() == "\\": c = self.cmd(); a = []; self.apply(c, a); return a
        c = self.s[self.i]; self.i += 1; return [("t", "−" if c == "-" else c, None)]

    def scripts(self, base_atom, first):
        """Lee _ y ^ (en cualquier orden) tras un atomo base y devuelve el atomo estructural."""
        sub = sup = None
        if first == "_": sub = self.arg()
        else: sup = self.arg()
        if self.peek() == "^" and sup is None: self.i += 1; sup = self.arg()
        elif self.peek() == "_" and sub is None: self.i += 1; sub = self.arg()
        if base_atom[0] == "fn" and sub is not None and sup is None:
            return ("x", f"<m:limLow><m:e>{render([base_atom])}</m:e>{E('lim', sub)}</m:limLow>")
        b = render([base_atom])
        if sub is not None and sup is not None: return ("x", f"<m:sSubSup><m:e>{b}</m:e>{E('sub', sub)}{E('sup', sup)}</m:sSubSup>")
        if sub is not None: return ("x", f"<m:sSub><m:e>{b}</m:e>{E('sub', sub)}</m:sSub>")
        return ("x", f"<m:sSup><m:e>{b}</m:e>{E('sup', sup)}</m:sSup>")

    def seq(self, stop=None):
        atoms = []
        while self.i < len(self.s):
            c = self.s[self.i]
            if stop and c == stop: break
            if self.s.startswith(r"\right", self.i): break
            if c == " ": self.i += 1; continue
            if c == "{": atoms.append(("g", self.group())); continue
            if c in "_^":
                self.i += 1; base = atoms.pop() if atoms else ("t", "", None); atoms.append(self.scripts(base, c)); continue
            if c == "\\": self.apply(self.cmd(), atoms); continue
            atoms.append(("t", "−" if c == "-" else c, None)); self.i += 1
        return atoms

    def apply(self, c, atoms):
        if c == r"\frac":
            n = self.group(); d = self.group(); atoms.append(("x", f"<m:f>{E('num', n)}{E('den', d)}</m:f>"))
        elif c == r"\sqrt":
            g = self.group(); atoms.append(("x", f'<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>{E("e", g)}</m:rad>'))
        elif c in (r"\sum", r"\prod"):
            sub = sup = None
            for _ in range(2):
                if self.peek() == "_" and sub is None: self.i += 1; sub = self.arg()
                elif self.peek() == "^" and sup is None: self.i += 1; sup = self.arg()
            body = self.group()
            hide = ("" if sub is not None else '<m:subHide m:val="1"/>') + ("" if sup is not None else '<m:supHide m:val="1"/>')
            simbolo = "∑" if c == r"\sum" else "∏"
            atoms.append(("x", f'<m:nary><m:naryPr><m:chr m:val="{simbolo}"/><m:limLoc m:val="undOvr"/>{hide}</m:naryPr>'
                               f"{E('sub', sub or [])}{E('sup', sup or [])}{E('e', body)}</m:nary>"))
        elif c == r"\left":
            if self.peek() == "\\": ini = self.cmd()
            else: ini = self.s[self.i]; self.i += 1
            inner = self.seq(); assert self.s.startswith(r"\right", self.i), "falta \\right"; self.i += len(r"\right")
            if self.peek() == "\\": fin = self.cmd()
            else: fin = self.s[self.i]; self.i += 1
            atoms.append(("x", f'<m:d><m:dPr><m:begChr m:val="{escape(DELIM[ini])}"/><m:endChr m:val="{escape(DELIM[fin])}"/></m:dPr>{E("e", inner)}</m:d>'))
        elif c == r"\mathrm": atoms.append(("t", self.raw_group(), "nor"))
        elif c == r"\text": atoms.append(("t", self.raw_group(), "nor"))
        elif c in (r"\hat", r"\bar"):
            g = self.group()
            if c == r"\hat": atoms.append(("x", f'<m:acc><m:accPr><m:chr m:val="̂"/></m:accPr>{E("e", g)}</m:acc>'))
            else: atoms.append(("x", f'<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>{E("e", g)}</m:bar>'))
        elif c == r"\limlow":
            base = self.raw_group(); lim = self.group()
            atoms.append(("x", f"<m:limLow><m:e>{R(base, 'nor')}</m:e>{E('lim', lim)}</m:limLow>"))
        elif c in FUNC: atoms.append(("fn", FUNC[c]))
        elif c in SIMB: atoms.append(("t", SIMB[c], None))
        else: raise ValueError(f"comando no admitido: {c}")


def omml(latex):
    p = Parser(latex); atoms = p.seq()
    assert p.i == len(latex), f"sobra texto sin analizar: {latex[p.i:p.i + 30]!r}"
    return render(atoms)
