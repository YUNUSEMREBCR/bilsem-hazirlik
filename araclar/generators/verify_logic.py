"""Independent constraints. Does not import or call the question generator."""
from itertools import permutations


def select(family, p, choices, shown):
    op = p.get("op")
    if family == "analoji":
        length = len(p["target"])
        n = range(length)
        hypotheses = [
            list(n)[::-1], [length-1,*list(n)[1:-1],0], [*list(n)[1:],0],
            [length-1,*list(n)[:-1]], [i ^ 1 if (i ^ 1) < length else i for i in n],
            list(n)[::2], [*n,length-1], [1,0,*list(n)[2:]],
            list(n), list(n)[:-1], [*n,0], [0,*n],
        ]
        altered = set()
        for transform in hypotheses:
            def apply(text):
                return "".join(text[index] for index in transform)
            if all(apply(before) == after for before, after in shown):
                altered.add(apply(p["target"]))
        if len(altered) != 1:
            raise ValueError(f"Analoji örnekleri tek bir sonuç vermiyor: {altered}")
        return [item in altered for item in choices]
    if family == "matris":
        masks = [
            lambda a,b: ["1" if x == "1" or y == "1" else "0" for x,y in zip(a,b)],
            lambda a,b: ["1" if x == y == "1" else "0" for x,y in zip(a,b)],
            lambda a,b: ["1" if x != y else "0" for x,y in zip(a,b)],
            lambda a,b: ["1" if x == "1" and y == "0" else "0" for x,y in zip(a,b)],
            lambda a,b: ["1" if x == "0" and y == "1" else "0" for x,y in zip(a,b)],
            lambda a,b: list(a[:3] + b[3:]),
            lambda a,b: ["1" if x == "1" or y == "1" else "0" for x,y in zip(reversed(a),reversed(b))],
            lambda a,b: list(a), lambda a,b: list(b),
        ]
        target = p["target"]
        if any(len(tile) != 6 or set(tile) - {"0","1"} for a,b,c in shown for tile in (a,b,c)):
            raise ValueError("Matris modelinde eksik hücre")
        candidates = {"".join(rule(*target)) for rule in masks
                      if all("".join(rule(a,b)) == output for a,b,output in shown)}
        if len(candidates) != 1:
            raise ValueError(f"Matris örnekleri tek bir sonuç vermiyor: {candidates}")
        return [item in candidates for item in choices]
    if family == "oruntu":
        gap = p["missing"]
        symbols = shown[:]
        if op == "repeat":
            def check(choice):
                sequence = symbols[:]
                sequence[gap] = choice
                return any(all(sequence[i] == sequence[i % size] for i in range(size, len(sequence)))
                           for size in range(1, len(p["cycle"]) + 1))
        else:
            def check(choice):
                sequence = symbols[:]
                sequence[gap] = int(choice)
                gaps = [b - a for a,b in zip(sequence, sequence[1:])]
                if op == "alternating":
                    return gaps[0] > 0 > gaps[1] and all(step == gaps[index % 2] for index,step in enumerate(gaps))
                increases = [b - a for a,b in zip(gaps, gaps[1:])]
                return all(value == (0 if op == "steady" else 1) for value in increases)
        return [check(item) for item in choices]
    if family == "donusum":
        n = p["size"]
        grid = [p["tile"][i:i+n] for i in range(0,n*n,n)]
        transpose = ["".join(row[i] for row in grid) for i in range(n)]
        result = {
            "cw": [r[::-1] for r in transpose], "ccw": transpose[::-1],
            "half": [r[::-1] for r in grid[::-1]], "vertical": [r[::-1] for r in grid],
            "horizontal": grid[::-1], "diagonal": transpose
        }[op]
        return [item == "".join(result) for item in choices]
    if family == "dikkat":
        goal = p["goal"]
        if op == "match":
            return [tuple(item) == tuple(goal) for item in choices]
        if op == "different":
            return [sum(item[:i] == goal[:i] and item[i] != goal[i] and item[i+1:] == goal[i+1:]
                        for i in range(len(goal))) == 1 for item in choices]
        if op == "motif":
            return [any(item[i:i+len(goal)] == goal for i in range(len(item)-len(goal)+1)) for item in choices]
        if op == "palindrome":
            return [all(item[i] == item[len(item)-1-i] for i in range(len(item)//2)) for item in choices]
        return [all(sum(1 for value in item if value == symbol) == count for symbol,count in goal.items()) for item in choices]
    if family == "sayi":
        values = p["numbers"]
        a,b,*more = values
        if op == "groups":
            return [sum(1 for _ in range(a) for _ in range(b)) == int(option) for option in choices]
        if op == "difference":
            return [b + int(option) == a for option in choices]
        if op == "change":
            return [int(option) + more[0] == a + b for option in choices]
        if op == "share":
            return [int(option) * b == a for option in choices]
        return [b + more[0] + int(option) == a for option in choices]
    if family == "butun":
        if op in ("cube_total","cube_support"):
            piles = p["heights"]
            if len(piles) != 9 or any(type(h) is not int or not 0 <= h <= 3 for h in piles):
                raise ValueError("Küp yükseklikleri geçersiz")
            solid = {(r,c,z) for r in range(3) for c in range(3) for z in range(piles[r*3+c])}
            assert all(z == 0 or (r,c,z-1) in solid for r,c,z in solid)
            if op == "cube_support":
                solid = {(r,c,z) for r,c,z in solid if (r,c,z+1) in solid}
            return [int(option) == len(solid) for option in choices]
        occupied = {i for i,bit in enumerate(p["given"]) if bit == "1"}
        target = {i for i,bit in enumerate(p["target"]) if bit == "1"}
        def fit(option):
            piece = {i for i,bit in enumerate(option) if bit == "1"}
            return not (occupied & piece) and (occupied | piece) == target
        return [fit(option) for option in choices]
    if family == "mantik":
        def legal(order):
            place = dict(zip(order, range(1,5)))
            constraints = {
                "before": lambda a,b: place[a] < place[b],
                "after": lambda a,b: place[a] > place[b],
                "at": lambda a,b: place[a] == b,
                "next": lambda a,b: abs(place[a]-place[b]) == 1,
                "right": lambda a,b: place[a]-place[b] == 1
            }
            return all(constraints[key](a,b) for a,key,b in p["clues"])
        orders = [order for order in permutations(p["symbols"]) if legal(order)]
        position = p.get("position")
        projection = {order[position-1] if position else "".join(order) for order in orders}
        if len(projection) != 1:
            raise ValueError(f"Sıralamada tek sonuç yok: {projection}")
        return [item in projection for item in choices]
    if family == "katlama":
        side = p["size"]
        expected = set()
        hole = {tuple(pair) for pair in p["holes"]}
        for row in range(side):
            for col in range(side):
                r,c,h,w = row,col,side,side
                for axis in p["axes"]:
                    if axis == "x":
                        assert w % 2 == 0
                        c = min(c,w-1-c)
                        w //= 2
                    else:
                        assert h % 2 == 0
                        r = min(r,h-1-r)
                        h //= 2
                if (r,c) in hole:
                    expected.add(row*side+col)
        assert len(expected) == len(hole) * 2**len(p["axes"])
        return [{i for i,bit in enumerate(item) if bit == "1"} == expected for item in choices]
    if family == "yon":
        if op == "code":
            decoding = {symbol: int(number) for number,symbol in p["code"].items()}
            return [[decoding.get(symbol) for symbol in option] == p["digits"] for option in choices]
        r,c = p["start"]
        offsets = {"U":(-1,0),"R":(0,1),"D":(1,0),"L":(0,-1)}
        facing = "URDL"[p.get("face",0)]
        turns = {"U": ("L","R"), "R": ("U","D"), "D": ("R","L"), "L": ("D","U")}
        for command in p["commands"]:
            if op == "relative" and command in "LR":
                facing = turns[facing][command == "R"]
                continue
            dr,dc = offsets[facing if op == "relative" else command]
            r,c = r+dr,c+dc
            if not (0 <= r < 4 and 0 <= c < 4):
                raise ValueError("Yol ızgaradan çıkıyor")
        return [item == p["map"][4*r+c] for item in choices]
    raise ValueError(family)
