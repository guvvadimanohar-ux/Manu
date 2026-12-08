import os
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

IMPACT_FONT = '/System/Library/Fonts/Supplemental/Impact.ttf'
ARIAL_BOLD = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
FUTURA = '/System/Library/Fonts/Supplemental/Futura.ttc'

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()

def make_die_cut(img, border=12, shadow_opacity=140):
    # img is RGBA
    alpha = img.split()[3]
    # Expand alpha mask for the white border
    dilated = alpha.filter(ImageFilter.MaxFilter(border * 2 + 1))
    
    # Outer dark shadow / stroke
    outer_dilated = dilated.filter(ImageFilter.MaxFilter(5))
    shadow = Image.new('RGBA', img.size, (15, 18, 25, shadow_opacity))
    shadow.putalpha(outer_dilated)
    
    # Pure white die-cut border
    white = Image.new('RGBA', img.size, (255, 255, 255, 255))
    white.putalpha(dilated)
    
    # Combine layers
    res = Image.new('RGBA', img.size, (0, 0, 0, 0))
    res.paste(shadow, (0, 0), shadow)
    res.paste(white, (0, 0), white)
    res.paste(img, (0, 0), img)
    return res

def fit_image(src_path, max_w, max_h):
    if not os.path.exists(src_path):
        return None
    im = Image.open(src_path).convert('RGBA')
    w, h = im.size
    scale = min(max_w / w, max_h / h)
    new_w, new_h = max(1, int(w * scale)), max(1, int(h * scale))
    return im.resize((new_w, new_h), Image.Resampling.LANCZOS)

def draw_centered_text(draw, xy, text, font, fill, stroke_fill=None, stroke_width=0):
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = xy[0] - tw / 2 - bbox[0]
    y = xy[1] - th / 2 - bbox[1]
    draw.text((x, y), text, font=font, fill=fill, stroke_fill=stroke_fill, stroke_width=stroke_width)

# ==============================================================================
# SHEET 1 STICKERS
# ==============================================================================

def create_sticker_svs(target_w=820, target_h=210):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    # Rounded badge background
    pad = 12
    rect = [pad, pad, target_w - pad, target_h - pad]
    draw.rounded_rectangle(rect, radius=24, fill=(16, 28, 54, 255), outline=(235, 179, 41, 255), width=6)
    
    # Inner decorative border
    inner_rect = [pad + 8, pad + 8, target_w - pad - 8, target_h - pad - 8]
    draw.rounded_rectangle(inner_rect, radius=18, outline=(255, 255, 255, 60), width=2)
    
    # Left Emblem / Shield
    cx, cy = 90, target_h // 2
    draw.ellipse([cx - 55, cy - 55, cx + 55, cy + 55], fill=(235, 179, 41, 255), outline=(255, 255, 255, 255), width=3)
    draw.ellipse([cx - 45, cy - 45, cx + 45, cy + 45], fill=(16, 28, 54, 255))
    font_emblem = get_font(IMPACT_FONT, 38)
    draw_centered_text(draw, (cx, cy), "SVS", font_emblem, (235, 179, 41, 255))
    
    # Main Title
    font_main = get_font(IMPACT_FONT, 64)
    draw_centered_text(draw, (target_w // 2 + 50, target_h // 2 - 28), "SVS GROUP OF INSTITUTIONS", font_main, (255, 255, 255, 255), stroke_fill=(0, 0, 0, 255), stroke_width=2)
    
    # Subtitle Pill
    font_sub = get_font(ARIAL_BOLD, 22)
    pill_w, pill_h = 580, 36
    px, py = target_w // 2 + 50, target_h // 2 + 36
    draw.rounded_rectangle([px - pill_w // 2, py - pill_h // 2, px + pill_w // 2, py + pill_h // 2], radius=12, fill=(235, 179, 41, 255))
    draw_centered_text(draw, (px, py), "B.TECH · COMPUTER SCIENCE & ENGINEERING · CGPA 7.84", font_sub, (16, 28, 54, 255))
    
    return make_die_cut(canvas, border=10)

def create_sticker_kulture(target_w=820, target_h=280):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    pad = 12
    draw.rounded_rectangle([pad, pad, target_w - pad, target_h - pad], radius=28, fill=(24, 14, 46, 255), outline=(138, 43, 226, 255), width=6)
    
    # Accent cyber stripes
    draw.rounded_rectangle([pad + 8, pad + 8, target_w - pad - 8, target_h - pad - 8], radius=22, outline=(0, 245, 212, 70), width=2)
    
    # Top Tag
    font_tag = get_font(ARIAL_BOLD, 20)
    tag_w, tag_h = 240, 30
    draw.rounded_rectangle([target_w // 2 - tag_w // 2, pad + 14, target_w // 2 + tag_w // 2, pad + 14 + tag_h], radius=10, fill=(0, 245, 212, 255))
    draw_centered_text(draw, (target_w // 2, pad + 14 + tag_h // 2), "AI & DATA ANALYTICS", font_tag, (24, 14, 46, 255))
    
    # Main Brand
    font_main = get_font(IMPACT_FONT, 82)
    draw_centered_text(draw, (target_w // 2, target_h // 2 + 4), "KULTURE HIRE", font_main, (255, 255, 255, 255), stroke_fill=(138, 43, 226, 255), stroke_width=3)
    
    # Bottom Subtitle
    font_sub = get_font(ARIAL_BOLD, 24)
    draw_centered_text(draw, (target_w // 2, target_h - 48), "DATA ANALYST INTERN (AI) · HYDERABAD", font_sub, (0, 245, 212, 255))
    
    return make_die_cut(canvas, border=10)

def create_sticker_mysql(target_w=330, target_h=230):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([10, 10, target_w - 10, target_h - 10], radius=24, fill=(0, 117, 143, 255), outline=(242, 145, 17, 255), width=5)
    
    # Logo
    logo = fit_image('downloaded_logos/mysql.png', 170, 100)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 28), logo)
    
    # Text
    font_main = get_font(IMPACT_FONT, 44)
    draw_centered_text(draw, (target_w // 2, target_h - 60), "MYSQL", font_main, (255, 255, 255, 255), stroke_fill=(0, 50, 70, 255), stroke_width=2)
    
    font_sub = get_font(ARIAL_BOLD, 18)
    draw_centered_text(draw, (target_w // 2, target_h - 26), "SQL · DATABASE · EDA", font_sub, (242, 145, 17, 255))
    
    return make_die_cut(canvas, border=8)

def create_sticker_powerbi(target_w=330, target_h=230):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([10, 10, target_w - 10, target_h - 10], radius=24, fill=(35, 35, 38, 255), outline=(242, 200, 17, 255), width=5)
    
    logo = fit_image('downloaded_logos/powerbi.png', 110, 100)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 22), logo)
        
    font_main = get_font(IMPACT_FONT, 44)
    draw_centered_text(draw, (target_w // 2, target_h - 62), "POWER BI", font_main, (242, 200, 17, 255), stroke_fill=(0, 0, 0, 255), stroke_width=2)
    
    font_sub = get_font(ARIAL_BOLD, 18)
    draw_centered_text(draw, (target_w // 2, target_h - 28), "EXECUTIVE DASHBOARDS", font_sub, (255, 255, 255, 255))
    
    return make_die_cut(canvas, border=8)

def create_sticker_python(target_w=260, target_h=230):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([8, 8, target_w - 8, target_h - 8], radius=24, fill=(48, 105, 152, 255), outline=(255, 212, 59, 255), width=5)
    
    logo = fit_image('downloaded_logos/python.png', 120, 110)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 22), logo)
        
    font_main = get_font(IMPACT_FONT, 44)
    draw_centered_text(draw, (target_w // 2, target_h - 48), "PYTHON", font_main, (255, 212, 59, 255), stroke_fill=(16, 40, 60, 255), stroke_width=2)
    
    return make_die_cut(canvas, border=8)

def create_sticker_mongodb(target_w=260, target_h=250):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([8, 8, target_w - 8, target_h - 8], radius=24, fill=(1, 30, 27, 255), outline=(0, 237, 100, 255), width=5)
    
    logo = fit_image('downloaded_logos/mongodb.png', 120, 120)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 22), logo)
        
    font_main = get_font(IMPACT_FONT, 42)
    draw_centered_text(draw, (target_w // 2, target_h - 58), "MONGODB", font_main, (0, 237, 100, 255), stroke_fill=(0, 0, 0, 255), stroke_width=2)
    
    font_sub = get_font(ARIAL_BOLD, 18)
    draw_centered_text(draw, (target_w // 2, target_h - 26), "NoSQL DATABASE", font_sub, (255, 255, 255, 220))
    
    return make_die_cut(canvas, border=8)

def create_sticker_campus_buddy(target_w=670, target_h=210):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([10, 10, target_w - 10, target_h - 10], radius=26, fill=(13, 59, 46, 255), outline=(52, 211, 153, 255), width=6)
    
    font_main = get_font(IMPACT_FONT, 58)
    draw_centered_text(draw, (target_w // 2, target_h // 2 - 24), "SMART CAMPUS BUDDY", font_main, (255, 255, 255, 255), stroke_fill=(6, 30, 22, 255), stroke_width=2)
    
    # Subtitle pill
    font_sub = get_font(ARIAL_BOLD, 20)
    pill_w, pill_h = 520, 34
    draw.rounded_rectangle([target_w // 2 - pill_w // 2, target_h // 2 + 28 - pill_h // 2, target_w // 2 + pill_w // 2, target_h // 2 + 28 + pill_h // 2], radius=10, fill=(52, 211, 153, 255))
    draw_centered_text(draw, (target_w // 2, target_h // 2 + 28), "NODE.JS · EXPRESS · MONGODB · REST APIs", font_sub, (13, 59, 46, 255))
    
    return make_die_cut(canvas, border=10)

# ==============================================================================
# SHEET 2 STICKERS
# ==============================================================================

def create_sticker_hyderabad(target_w=370, target_h=370):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([12, 12, target_w - 12, target_h - 12], radius=32, fill=(186, 64, 45, 255), outline=(245, 213, 140, 255), width=6)
    draw.rounded_rectangle([22, 22, target_w - 22, target_h - 22], radius=24, outline=(255, 255, 255, 80), width=2)
    
    # Center decorative star / seal
    draw.ellipse([target_w // 2 - 90, 80, target_w // 2 + 90, 260], fill=(245, 213, 140, 255), outline=(255, 255, 255, 255), width=3)
    draw.ellipse([target_w // 2 - 80, 90, target_w // 2 + 80, 250], fill=(186, 64, 45, 255))
    
    font_center = get_font(IMPACT_FONT, 52)
    draw_centered_text(draw, (target_w // 2, 170), "HYD", font_center, (245, 213, 140, 255))
    
    font_city = get_font(IMPACT_FONT, 46)
    draw_centered_text(draw, (target_w // 2, 48), "HYDERABAD", font_city, (255, 255, 255, 255), stroke_fill=(100, 20, 10, 255), stroke_width=2)
    
    font_state = get_font(ARIAL_BOLD, 24)
    draw_centered_text(draw, (target_w // 2, target_h - 70), "TELANGANA · INDIA", font_state, (245, 213, 140, 255))
    
    font_year = get_font(ARIAL_BOLD, 18)
    draw_centered_text(draw, (target_w // 2, target_h - 38), "EST. 2026", font_year, (255, 255, 255, 200))
    
    return make_die_cut(canvas, border=10)

def create_sticker_java(target_w=300, target_h=310):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([10, 10, target_w - 10, target_h - 10], radius=26, fill=(234, 45, 46, 255), outline=(255, 255, 255, 255), width=5)
    
    logo = fit_image('downloaded_logos/java.png', 160, 160)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 26), logo)
        
    font_main = get_font(IMPACT_FONT, 52)
    draw_centered_text(draw, (target_w // 2, target_h - 70), "JAVA", font_main, (255, 255, 255, 255), stroke_fill=(120, 15, 15, 255), stroke_width=2)
    
    font_sub = get_font(ARIAL_BOLD, 20)
    draw_centered_text(draw, (target_w // 2, target_h - 32), "DSA & OOPs", font_sub, (255, 230, 230, 255))
    
    return make_die_cut(canvas, border=8)

def create_sticker_ieee(target_w=270, target_h=340):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([10, 10, target_w - 10, target_h - 10], radius=26, fill=(0, 98, 155, 255), outline=(255, 255, 255, 255), width=5)
    
    logo = fit_image('downloaded_logos/ieee.png', 170, 150)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 30), logo)
        
    font_main = get_font(IMPACT_FONT, 46)
    draw_centered_text(draw, (target_w // 2, target_h - 85), "IEEE", font_main, (255, 255, 255, 255))
    
    font_sub = get_font(ARIAL_BOLD, 17)
    draw_centered_text(draw, (target_w // 2, target_h - 45), "BLENDED LEARNING", font_sub, (180, 225, 255, 255))
    draw_centered_text(draw, (target_w // 2, target_h - 24), "PROGRAM", font_sub, (180, 225, 255, 255))
    
    return make_die_cut(canvas, border=8)

def create_sticker_nodejs(target_w=270, target_h=250):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([8, 8, target_w - 8, target_h - 8], radius=24, fill=(34, 34, 34, 255), outline=(104, 160, 99, 255), width=5)
    
    logo = fit_image('downloaded_logos/nodejs.png', 130, 120)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 22), logo)
        
    font_main = get_font(IMPACT_FONT, 42)
    draw_centered_text(draw, (target_w // 2, target_h - 58), "NODE.JS", font_main, (104, 160, 99, 255), stroke_fill=(0, 0, 0, 255), stroke_width=2)
    
    font_sub = get_font(ARIAL_BOLD, 18)
    draw_centered_text(draw, (target_w // 2, target_h - 26), "BACKEND RUNTIME", font_sub, (255, 255, 255, 200))
    
    return make_die_cut(canvas, border=8)

def create_sticker_github(target_w=160, target_h=160):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.ellipse([6, 6, target_w - 6, target_h - 6], fill=(24, 23, 23, 255), outline=(255, 255, 255, 255), width=4)
    
    logo = fit_image('downloaded_logos/github.png', 80, 80)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 20), logo)
        
    font_main = get_font(IMPACT_FONT, 28)
    draw_centered_text(draw, (target_w // 2, target_h - 32), "GITHUB", font_main, (255, 255, 255, 255))
    
    return make_die_cut(canvas, border=6)

def create_sticker_cambridge(target_w=270, target_h=320):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([10, 10, target_w - 10, target_h - 10], radius=26, fill=(139, 0, 0, 255), outline=(218, 165, 32, 255), width=5)
    
    logo = fit_image('downloaded_logos/cambridge.png', 130, 130)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 22), logo)
        
    font_main = get_font(IMPACT_FONT, 38)
    draw_centered_text(draw, (target_w // 2, target_h - 96), "CAMBRIDGE", font_main, (255, 255, 255, 255))
    
    font_b2 = get_font(IMPACT_FONT, 34)
    draw_centered_text(draw, (target_w // 2, target_h - 58), "LEVEL B2", font_b2, (218, 165, 32, 255))
    
    font_sub = get_font(ARIAL_BOLD, 16)
    draw_centered_text(draw, (target_w // 2, target_h - 26), "ENGLISH EMPOWER", font_sub, (255, 255, 255, 200))
    
    return make_die_cut(canvas, border=8)

def create_sticker_tableau(target_w=250, target_h=260):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([8, 8, target_w - 8, target_h - 8], radius=24, fill=(245, 247, 250, 255), outline=(31, 78, 121, 255), width=5)
    
    logo = fit_image('downloaded_logos/tableau.png', 140, 120)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 24), logo)
        
    font_main = get_font(IMPACT_FONT, 42)
    draw_centered_text(draw, (target_w // 2, target_h - 60), "TABLEAU", font_main, (31, 78, 121, 255), stroke_fill=(255, 255, 255, 255), stroke_width=1)
    
    font_sub = get_font(ARIAL_BOLD, 17)
    draw_centered_text(draw, (target_w // 2, target_h - 26), "DATA VISUALS", font_sub, (233, 118, 39, 255))
    
    return make_die_cut(canvas, border=8)

def create_sticker_javascript(target_w=260, target_h=250):
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    
    draw.rounded_rectangle([8, 8, target_w - 8, target_h - 8], radius=24, fill=(247, 223, 30, 255), outline=(0, 0, 0, 255), width=5)
    
    logo = fit_image('downloaded_logos/javascript.png', 120, 120)
    if logo:
        canvas.paste(logo, (target_w // 2 - logo.width // 2, 20), logo)
        
    font_main = get_font(IMPACT_FONT, 38)
    draw_centered_text(draw, (target_w // 2, target_h - 58), "JAVASCRIPT", font_main, (0, 0, 0, 255))
    
    font_sub = get_font(ARIAL_BOLD, 17)
    draw_centered_text(draw, (target_w // 2, target_h - 26), "MODERN ES6+", font_sub, (50, 50, 50, 255))
    
    return make_die_cut(canvas, border=8)

def paste_centered(sheet, sticker, crop_box):
    left, top, right, bottom = crop_box
    box_w, box_h = right - left, bottom - top
    # Scale sticker to fit inside crop_box with 10px breathing room
    scale = min((box_w - 12) / sticker.width, (box_h - 12) / sticker.height)
    if scale < 1.0:
        new_w, new_h = int(sticker.width * scale), int(sticker.height * scale)
        sticker = sticker.resize((new_w, new_h), Image.Resampling.LANCZOS)
    
    x = left + (box_w - sticker.width) // 2
    y = top + (box_h - sticker.height) // 2
    sheet.paste(sticker, (x, y), sticker)

def main():
    print("Generating Sheet 1 (贴纸1)...")
    sheet1 = Image.new('RGBA', (1024, 1365), (0, 0, 0, 0))
    
    stk_svs = create_sticker_svs()
    paste_centered(sheet1, stk_svs, (91, 32, 932, 259))
    
    stk_kulture = create_sticker_kulture()
    paste_centered(sheet1, stk_kulture, (98, 253, 945, 561))
    
    stk_mysql = create_sticker_mysql()
    paste_centered(sheet1, stk_mysql, (44, 577, 397, 827))
    
    stk_powerbi = create_sticker_powerbi()
    paste_centered(sheet1, stk_powerbi, (381, 557, 735, 815))
    
    stk_python = create_sticker_python()
    paste_centered(sheet1, stk_python, (97, 827, 387, 1077))
    
    stk_mongo = create_sticker_mongodb()
    paste_centered(sheet1, stk_mongo, (657, 820, 947, 1090))
    
    stk_campus = create_sticker_campus_buddy()
    paste_centered(sheet1, stk_campus, (170, 1102, 866, 1338))
    
    sheet1.save('new_stickers/sheet1.png')
    sheet1.save('new_stickers/sheet1.webp', quality=95, method=6)
    print("Sheet 1 generated successfully!")
    
    print("Generating Sheet 2 (贴纸2)...")
    sheet2 = Image.new('RGBA', (1024, 1365), (0, 0, 0, 0))
    
    stk_hyd = create_sticker_hyderabad()
    paste_centered(sheet2, stk_hyd, (0, 12, 401, 420))
    
    stk_java = create_sticker_java()
    paste_centered(sheet2, stk_java, (404, 45, 728, 387))
    
    stk_ieee = create_sticker_ieee()
    paste_centered(sheet2, stk_ieee, (719, 33, 1009, 409))
    
    stk_node = create_sticker_nodejs()
    paste_centered(sheet2, stk_node, (28, 438, 318, 708))
    
    stk_github = create_sticker_github()
    paste_centered(sheet2, stk_github, (618, 608, 790, 790))
    
    stk_cambridge = create_sticker_cambridge()
    paste_centered(sheet2, stk_cambridge, (37, 712, 327, 1065))
    
    stk_tableau = create_sticker_tableau()
    paste_centered(sheet2, stk_tableau, (723, 1020, 995, 1307))
    
    stk_js = create_sticker_javascript()
    paste_centered(sheet2, stk_js, (13, 1064, 302, 1334))
    
    sheet2.save('new_stickers/sheet2.png')
    sheet2.save('new_stickers/sheet2.webp', quality=95, method=6)
    print("Sheet 2 generated successfully!")

if __name__ == '__main__':
    main()
