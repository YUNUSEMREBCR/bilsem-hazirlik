"""Local SVG illustrations for original, structured practice models."""
from html import escape
from math import cos, pi, sin, sqrt

PALETTE = {"T":"#453e9d", "S":"#187065", "C":"#b85821", "D":"#316391",
           "H":"#8d3862", "X":"#334155", "E":"#92561d", "P":"#416528",
           "A":"#715617", "L":"#7b4974"}
LINE = "#c5d0e3"
INK = "#24334e"
INDIGO = "#5365cf"


def polygon(points, color, stroke="none"):
    data = " ".join(f"{x:.2f},{y:.2f}" for x,y in points)
    return f'<polygon points="{data}" fill="{color}" stroke="{stroke}" stroke-width="1.3"/>'


def rect(x,y,w,h,fill,stroke="none",radius=0):
    return f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" rx="{radius}" fill="{fill}" stroke="{stroke}"/>'


def circle(x,y,r,fill,stroke="none",weight=1):
    return f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{r:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{weight}"/>'


def line(x,y,x2,y2,stroke=INK,width=2,dash=None):
    pattern = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{x:.2f}" y1="{y:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round"{pattern}/>'


def text(value,x,y,size=19,color=INK,weight=700):
    return (f'<text x="{x:.2f}" y="{y:.2f}" fill="{color}" font-family="system-ui,sans-serif" '
            f'font-weight="{weight}" font-size="{size}" text-anchor="middle" dominant-baseline="central">{escape(str(value))}</text>')


def svg(body,w,h):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>\n'


def glyph(mark,x,y,r):
    color = PALETTE[mark]
    if mark == "C":
        return circle(x,y,r*.83,color)
    if mark == "S":
        return rect(x-r*.73,y-r*.73,r*1.46,r*1.46,color,radius=3)
    if mark == "E":
        return circle(x,y,r*.69,"none",color,max(2,r*.30))
    if mark == "X":
        return rect(x-r*.28,y-r,r*.56,r*2,color,radius=2) + rect(x-r,y-r*.28,r*2,r*.56,color,radius=2)
    if mark == "L":
        return circle(x,y,r*.9,color) + circle(x+r*.41,y-r*.25,r*.69,"#ffffff")
    count = {"A":10,"T":3,"D":4,"H":6,"P":5}[mark]
    points = []
    for i in range(count):
        angle = 2*pi*i/count-pi/2
        radius = r*.48 if mark == "A" and i%2 else r
        points.append((x+radius*cos(angle), y+radius*sin(angle)))
    return polygon(points,color)


def strip(symbols,x,y,w,h):
    if not symbols:
        return ""
    gap = min(w/(len(symbols)+.28), h*.88)
    return "".join(glyph(k,x+(i-(len(symbols)-1)/2)*gap,y,min(gap*.34,h*.38)) for i,k in enumerate(symbols))


def grid(data, cols, rows, x, y, w, h, style="tile"):
    step = min(w/(cols+.06), h/(rows+.06), 38)
    left, top = x-cols*step/2, y-rows*step/2
    shapes = []
    for idx,value in enumerate(data):
        iy,ix = divmod(idx,cols)
        a,b = left+step*ix,top+step*iy
        background = "#f1f4fb" if value in ("0","-") else "#dfe6fb"
        shapes.append(rect(a,b,step,step,background,LINE,2))
        if style == "height" and value:
            shapes.append(text(value,a+step/2,b+step/2,min(20,max(9,int(step*.63)))))
        elif style == "route" and value != "-":
            if value == "@":
                shapes.append(circle(a+step/2,b+step/2,step*.32,INDIGO))
                shapes.append(text("B",a+step/2,b+step/2,min(17,int(step*.5)),"#ffffff"))
            else:
                shapes.append(glyph(value,a+step/2,b+step/2,step*.30))
        elif style == "holes" and value == "1":
            shapes.append(circle(a+step/2,b+step/2,step*.21,INK))
        elif style == "tile" and value == "1":
            shapes.append(rect(a+step*.17,b+step*.17,step*.66,step*.66,INDIGO,radius=3))
        elif style == "tile" and value not in ("1","0"):
            shapes.append(glyph(value,a+step/2,b+step/2,step*.29))
    return "".join(shapes),left,top,step


def cubes(heights,x,y,w,h):
    scale = min(w/8.1,h/5.75)
    def project(r,c,z):
        return (x+(c-r)*scale*.92, y+(r+c-2)*scale*.42-z*scale*.72+scale*.88)
    blocks = []
    coordinates = [(r,c,z) for r in range(3) for c in range(3) for z in range(heights[r*3+c])]
    for r,c,z in sorted(coordinates,key=lambda p:(p[0]+p[1],p[2])):
        front_right = [project(r+1,c,z),project(r+1,c+1,z),project(r+1,c+1,z+1),project(r+1,c,z+1)]
        front_left = [project(r,c+1,z),project(r+1,c+1,z),project(r+1,c+1,z+1),project(r,c+1,z+1)]
        top = [project(r,c,z+1),project(r,c+1,z+1),project(r+1,c+1,z+1),project(r+1,c,z+1)]
        blocks.extend([polygon(front_right,"#929fdf",INK),polygon(front_left,"#7283ce",INK),polygon(top,"#d9e0ff",INK)])
    return "".join(blocks)


def render(kind,data,x,y,w,h):
    if kind == "glyphs":
        return strip(data,x,y,w,h)
    if kind in ("bits","tile","punch"):
        cols = 3 if kind=="bits" else int(sqrt(len(data)))
        return grid(data,cols,len(data)//cols,x,y,w,h,"holes" if kind=="punch" else "tile")[0]
    if kind == "number":
        return text(data,x,y,min(43,int(h*.62)))
    if kind == "unknown":
        return circle(x,y, min(23,h*.35),"#e7eafa") + text("?",x,y,26,"#414fae")
    if kind == "arrow":
        return line(x-12,y,x+12,y,INDIGO,3) + polygon([(x+12,y),(x+4,y-6),(x+4,y+6)],INDIGO)
    if kind == "mirror":
        return line(x,y-h*.41,x,y+h*.41,INDIGO,3,"6 5")
    if kind.startswith("step_"):
        cell = min(w/len(data),74)
        drawn = []
        for i,item in enumerate(data):
            cx = x+(i-(len(data)-1)/2)*cell
            drawn.append(rect(cx-cell*.42,y-cell*.35,cell*.84,cell*.7,"#ffffff",LINE,8))
            if item == "?":
                drawn.append(text("?",cx,y,19,"#414fae"))
            elif kind == "step_glyphs":
                drawn.append(glyph(item,cx,y,min(19,cell*.26)))
            else:
                drawn.append(text(item,cx,y,min(24,int(cell*.42))))
        return "".join(drawn)
    if kind == "route":
        grid_values = list(data["map"])
        r,c = data["start"]
        grid_values[r*4+c] = "@"
        return grid(grid_values,4,4,x,y,w,h,"route")[0]
    if kind == "transform":
        n = data["size"]
        art,left,top,step = grid(data["tile"],n,n,x,y,w,h)
        if data["op"] == "vertical":
            art += line(x,top-5,x,top+n*step+5,INK,2.5,"5 4")
        if data["op"] == "diagonal":
            art += line(left-3,top-3,left+n*step+3,top+n*step+3,INK,2.5,"5 4")
        return art
    if kind in ("fold","holes"):
        side = data["size"]
        width = side//2 if kind == "holes" and "x" in data["axes"] else side
        height = side//2 if kind == "holes" and "y" in data["axes"] else side
        marks = {tuple(value) for value in data["holes"]} if kind == "holes" else set()
        cells = ["1" if (r,c) in marks else "0" for r in range(height) for c in range(width)]
        drawn,left,top,step = grid(cells,width,height,x,y,w,h,"holes")
        if kind == "fold" and "x" in data["axes"]:
            drawn += line(x,top-4,x,top+height*step+4,INDIGO,3,"5 4")
        if kind == "fold" and "y" in data["axes"]:
            drawn += line(left-4,y,left+width*step+4,y,INDIGO,3,"5 4")
        return drawn
    if kind == "heightmap":
        return grid(data,3,3,x,y,w,h,"height")[0]
    if kind == "cubes":
        return cubes(data,x,y,w,h)
    raise ValueError(kind)


def illustration(rows):
    width = 600
    row_height = 100 if len(rows) > 1 else 158
    margin = 10
    height = margin*2+len(rows)*row_height
    body = rect(0,0,width,height,"#ffffff",radius=16)
    for row_index,row in enumerate(rows):
        panel_width = (width-2*margin)/len(row)
        for column,item in enumerate(row):
            left = margin+column*panel_width
            top = margin+row_index*row_height
            center = left+panel_width/2
            if item["kind"] != "arrow":
                body += rect(left+4,top+4,panel_width-8,row_height-8,"#f7f8fd","#e1e6f3",12)
            label = item["label"]
            if label:
                body += text(label,center,top+17,13,"#506184",680)
            body += render(item["kind"],item["data"],center,top+row_height/2+(11 if label else 0),
                           panel_width-20,row_height-(43 if label else 18))
    return svg(body,width,height)


def option_art(kind,value):
    offset = 97 if kind in ("tile","punch","bits") else 71
    return svg(rect(0,0,180,120,"#ffffff",radius=12) + render(kind,value,90,60,168,offset),180,120)
