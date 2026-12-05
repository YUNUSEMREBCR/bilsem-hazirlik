"""Deterministic models for original practice questions."""
from itertools import permutations


GLYPHS = {
    "T": "üçgen", "S": "kare", "C": "daire", "D": "baklava",
    "H": "altıgen", "X": "artı", "E": "halka", "P": "beşgen",
    "A": "yıldız", "L": "hilal",
}
CATEGORIES = {
    "analoji": "Görsel benzeşim ve analoji", "matris": "Görsel matrisler",
    "oruntu": "Örüntü ve desen tamamlama", "donusum": "Zihinsel döndürme ve simetri",
    "dikkat": "Dikkat ve görsel algı", "sayi": "Sayısal akıl yürütme",
    "butun": "Parça-bütün ve küp ilişkileri", "mantik": "Mantıksal çıkarım ve sınıflandırma",
    "katlama": "Kâğıt katlama", "yon": "Yön bulma ve şifre çözme",
}
QUOTAS = dict(zip(CATEGORIES, [8, 7, 6, 5, 5, 5, 4, 4, 3, 3], strict=True))
ANALOGY = {
    "reverse": lambda x: x[::-1], "ends": lambda x: x[-1] + x[1:-1] + x[0],
    "left": lambda x: x[1:] + x[:1], "right": lambda x: x[-1:] + x[:-1],
    "pairs": lambda x: "".join(x[i:i + 2][::-1] for i in range(0, len(x), 2)),
    "odd": lambda x: x[::2], "echo": lambda x: x + x[-1],
    "middle": lambda x: x[1] + x[0] + x[2:],
}
MATRIX = {
    "union": lambda a, b: a | b, "both": lambda a, b: a & b,
    "one": lambda a, b: a ^ b, "left": lambda a, b: a & ~b,
    "right": lambda a, b: b & ~a, "join": lambda a, b: (a & 56) | (b & 7),
    "reverse": lambda a, b: int(f"{a | b:06b}"[::-1], 2),
}
DIRECTIONS = [(-1, 0), (0, 1), (1, 0), (0, -1)]
LETTERS = "ABCDEF"


def panel(kind, data, label=""):
    return {"kind": kind, "data": data, "label": label}


def binary(a, b, mode):
    return f"{MATRIX[mode](int(a, 2), int(b, 2)):06b}"


def transform(tile, size, operation):
    result = ["0"] * len(tile)
    last = size - 1
    for index, value in enumerate(tile):
        row, col = divmod(index, size)
        new_row, new_col = {
            "cw": (col, last - row), "ccw": (last - col, row),
            "half": (last - row, last - col), "vertical": (row, last - col),
            "horizontal": (last - row, col), "diagonal": (col, row),
            "keep": (row, col),
        }[operation]
        result[new_row * size + new_col] = value
    return "".join(result)


def positions_match(order, clues):
    for symbol, action, other in clues:
        index = order.index(symbol)
        if action == "before" and index >= order.index(other):
            return False
        if action == "after" and index <= order.index(other):
            return False
        if action == "at" and index != other - 1:
            return False
        if action == "next" and abs(index - order.index(other)) != 1:
            return False
        if action == "right" and index != order.index(other) + 1:
            return False
    return True


def expanded_fold(size, axes, holes):
    width = height = size
    trace = []
    for axis in axes:
        trace.append((axis, width, height))
        if axis == "x":
            width //= 2
        else:
            height //= 2
    dots = set(tuple(pair) for pair in holes)
    for axis, width, height in reversed(trace):
        dots |= {(r, width - 1 - c) if axis == "x" else (height - 1 - r, c) for r, c in dots}
    return "".join("1" if (r, c) in dots else "0" for r in range(size) for c in range(size))


def walk(parameters):
    row, col = parameters["start"]
    facing = parameters.get("face", 0)
    for move in parameters["commands"]:
        if parameters["op"] == "relative":
            if move != "F":
                facing = (facing + (1 if move == "R" else -1)) % 4
                continue
            dr, dc = DIRECTIONS[facing]
        else:
            dr, dc = DIRECTIONS["URDL".index(move)]
        row, col = row + dr, col + dc
        if not (0 <= row < 4 and 0 <= col < 4):
            raise ValueError("Yol ızgaradan çıkıyor")
    return parameters["map"][row * 4 + col]


def build(family, p):
    op = p.get("op")
    layout = []
    wrong = p.get("wrong", [])
    if family == "analoji":
        action = ANALOGY[op]
        answer = action(p["target"])
        for example in p["examples"]:
            layout.append([panel("glyphs", example, "Önce"), panel("arrow", ""), panel("glyphs", action(example), "Sonra")])
        layout.append([panel("glyphs", p["target"], "Önce"), panel("arrow", ""), panel("unknown", "", "Sonra")])
        wrong = wrong or [rule(p["target"]) for rule in ANALOGY.values() if len(rule(p["target"])) == len(answer)]
        return layout, "glyphs", answer, wrong
    if family == "matris":
        for a, b in p["examples"]:
            layout.append([panel("bits", a, "Sol"), panel("bits", b, "Sağ"), panel("bits", binary(a, b, op), "Sonuç")])
        a, b = p["target"]
        answer = binary(a, b, op)
        layout.append([panel("bits", a, "Sol"), panel("bits", b, "Sağ"), panel("unknown", "", "Sonuç")])
        wrong = wrong or [binary(a, b, other) for other in MATRIX] + [a, b]
        return layout, "bits", answer, wrong
    if family == "oruntu":
        if op == "repeat":
            period = p["cycle"]
            sequence = [period[index % len(period)] for index in range(p["length"])]
            kind = "glyphs"
        else:
            sequence = [p["start"]]
            for index in range(p["length"] - 1):
                if op == "alternating":
                    step = p["steps"][index % 2]
                else:
                    step = p["step"] if op == "steady" else p["step"] + index
                sequence.append(sequence[-1] + step)
            kind = "number"
        index = p["missing"]
        visible = sequence[:]
        visible[index] = "?"
        return [[panel("step_" + kind, visible)]], kind, str(sequence[index]), wrong
    if family == "donusum":
        size = p["size"]
        answer = transform(p["tile"], size, op)
        wrong = wrong or [transform(p["tile"], size, other) for other in ("cw","ccw","half","vertical","horizontal","diagonal","keep")]
        return [[panel("transform", p, "Başlangıç"), panel("arrow", ""), panel("unknown", "", "Sonuç")]], "tile", answer, wrong
    if family == "dikkat":
        options = p["options"]
        goal = p["goal"]
        if op == "match":
            predicate = lambda s: s == goal
        elif op == "different":
            predicate = lambda s: len(s) == len(goal) and sum(a != b for a, b in zip(s, goal)) == 1
        elif op == "motif":
            predicate = lambda s: goal in s
        elif op == "palindrome":
            predicate = lambda s: s == s[::-1]
        else:
            predicate = lambda s: all(s.count(mark) == count for mark, count in goal.items())
        answer, = (item for item in options if predicate(item))
        reference = goal if isinstance(goal, str) else "".join(g * n for g,n in goal.items())
        return [[panel("glyphs" if reference else "mirror", reference, "Bakılacak parça" if reference else "Orta çizgi")]], "glyphs", answer, options
    if family == "sayi":
        a, b, *tail = p["numbers"]
        if op == "groups":
            answer = a * b
        elif op == "difference":
            answer = a - b
        elif op == "change":
            answer = a + b - tail[0]
        elif op == "share":
            answer = a // b
        else:
            answer = a - b - tail[0]
        panels = [panel("number", n, label) for n, label in zip(p["numbers"], p["labels"], strict=True)]
        return [panels], "number", str(answer), wrong
    if family == "butun":
        if op in ("cube_total", "cube_support"):
            heights = p["heights"]
            answer = sum(heights) if op == "cube_total" else sum(max(0, h - 1) for h in heights)
            return [[panel("cubes", heights, "Küp yapısı"), panel("heightmap", heights, "Üstten plan")]], "number", str(answer), wrong
        answer = "".join("1" if a == "1" and b == "0" else "0" for a, b in zip(p["target"], p["given"], strict=True))
        layout = [[panel("tile", p["target"], "Hedef"), panel("tile", p["given"], "Yerleştirilen")]]
        return layout, "tile", answer, wrong
    if family == "mantik":
        possible = [order for order in permutations(p["symbols"]) if positions_match(order, p["clues"])]
        position = p.get("position")
        choices = {"".join(row) if position is None else row[position - 1] for row in possible}
        answer, = choices
        return [[panel("glyphs", p["symbols"], "Kullanılan kartlar")]], "glyphs", answer, wrong
    if family == "katlama":
        size = p["size"]
        answer = expanded_fold(size, p["axes"], p["holes"])
        return [[panel("fold", p, "Kat yeri"), panel("holes", p, "Katlı kâğıt")]], "tile", answer, wrong
    if family == "yon":
        if op == "code":
            answer = "".join(p["code"][str(number)] for number in p["digits"])
            labels = [panel("number", number, GLYPHS[mark]) for number, mark in p["code"].items()]
            return [labels, [panel("step_number", p["digits"], "Okunacak şifre")]], "glyphs", answer, wrong
        return [[panel("route", p, "Başlangıç ve hedefler")]], "glyphs", walk(p), wrong
    raise ValueError(family)
