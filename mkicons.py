from PIL import Image, ImageDraw

def make(size):
    S = size*4
    img = Image.new('RGBA', (S, S), (0,0,0,0))
    d = ImageDraw.Draw(img)
    # background rounded square with vertical gradient
    bg = Image.new('RGBA', (S, S), (0,0,0,0))
    gd = ImageDraw.Draw(bg)
    for y in range(S):
        t = y/S
        r = int(29 + (51-29)*t); g = int(20 + (34-20)*t); b = int(9 + (15-9)*t)
        gd.line([(0,y),(S,y)], fill=(r,g,b,255))
    mask = Image.new('L', (S,S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0,0,S-1,S-1], radius=int(S*0.22), fill=255)
    img.paste(bg, (0,0), mask)
    d = ImageDraw.Draw(img)
    # pipe elbow (two rounded bars)
    amber = (255,176,32,255); edge = (138,74,0,255); hi = (255,215,122,255)
    def bar(box, radius, fill):
        d.rounded_rectangle(box, radius=radius, fill=fill)
    lw = int(S*0.20)
    # horizontal segment
    hx0, hy0, hx1, hy1 = int(S*0.17), int(S*0.36), int(S*0.83), int(S*0.36)+lw
    # vertical segment
    vx0, vy0, vx1, vy1 = int(S*0.83)-lw, int(S*0.36), int(S*0.83), int(S*0.84)
    for grow, col in ((int(S*0.022), edge), (0, amber)):
        bar([hx0-grow, hy0-grow, hx1+grow, hy1+grow], int(lw*0.45)+grow, col)
        bar([vx0-grow, vy0-grow, vx1+grow, vy1+grow], int(lw*0.45)+grow, col)
    # highlight
    d.rounded_rectangle([hx0+int(S*0.03), hy0+int(S*0.03), hx1-int(S*0.03), hy0+int(S*0.055)], radius=int(S*0.01), fill=hi)
    d.rounded_rectangle([vx0+int(S*0.03), vy0+int(S*0.03), vx0+int(S*0.055), vy1-int(S*0.05)], radius=int(S*0.01), fill=hi)
    # flange ring at the end of the vertical pipe
    fx0, fy0 = vx0-int(S*0.03), vy1-int(S*0.05)
    fx1, fy1 = vx1+int(S*0.03), vy1
    d.rounded_rectangle([fx0, fy0, fx1, fy1], radius=int(lw*0.2), fill=edge)
    d.rounded_rectangle([fx0+int(S*0.012), fy0+int(S*0.012), fx1-int(S*0.012), fy1-int(S*0.012)], radius=int(lw*0.15), fill=amber)
    return img.resize((size,size), Image.LANCZOS)

make(192).save('icon-192.png')
make(512).save('icon-512.png')
make(180).save('apple-touch-icon.png')
print('ok')
