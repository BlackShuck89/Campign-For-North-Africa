"""Prepare the tested native runtime and app icon without including any user data."""
from pathlib import Path
from PIL import Image, ImageDraw
import tarfile

root=Path(__file__).resolve().parent
folder=next(p for p in (root.parent/'dist').glob('CampaignDesk-*') if p.is_dir())
with tarfile.open(root/'engine.tar.gz','w:gz',compresslevel=4) as tar:
    for file in folder.iterdir():
        if file.name=='runtime' or file.suffix in ('.mjs','.html','.json'):
            tar.add(file,arcname=file.name)

icons=root/'icons'
icons.mkdir(exist_ok=True)
im=Image.new('RGBA',(1024,1024))
draw=ImageDraw.Draw(im)
draw.rounded_rectangle((36,36,988,988),radius=205,fill='#173c35')
draw.polygon([(512,97),(867,306),(867,718),(512,927),(157,718),(157,306)],outline='#efc589',width=39)
draw.polygon([(512,184),(666,708),(512,586),(358,708)],fill='#fff4dc')
draw.polygon([(512,184),(666,708),(512,586)],fill='#d47442')
draw.ellipse((464,717,560,813),fill='#efc589')
for size,file in [(32,'32x32'),(128,'128x128'),(256,'128x128@2x'),(512,'icon')]:
    im.resize((size,size),Image.Resampling.LANCZOS).save(icons/(file+'.png'))
im.save(icons/'icon.ico')
im.save(icons/'icon.icns')
