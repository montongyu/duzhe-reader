"""Create two original reading samples in a dedicated integration-test folder."""
import os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import textwrap

root=Path(os.environ["LOCALAPPDATA"])/"DuzheReaderTest04"
root.mkdir(exist_ok=True)
assert root.resolve()==root
pdfmetrics.registerFont(TTFont("CN",r"C:\Windows\Fonts\msyh.ttc",subfontIndex=0))
for dual in (False,True):
    dest=root/("dual.pdf" if dual else "paper.pdf")
    if dest.exists():continue
    c=Canvas(str(dest),pagesize=(560,760))
    c.setTitle("Multi-scale features")
    for page in range(3 if dual else 2):
        def line(x,y,s,font="Times-Roman",size=14,color="#18273a"):
            c.setFont(font,size)
            c.setFillColor(color)
            c.drawString(x,y,s)
        line(48,718,"READING SAMPLE     /     "+("BILINGUAL" if dual else "ORIGINAL")+"                                      0"+str(page+1),"Helvetica-Bold",10,"#3264bd")
        line(48,682,["Multi-scale features","Comparing feature maps","Notes on evaluation"][page],"Times-Bold",25)
        sections=[
            ("Boundary detail is easy to lose when a feature map is reduced in size. A fine grid can preserve a thin contour, while a coarser grid provides a wider view of the region around it.",
             "特征图缩小时容易丢失边界细节。精细的网格可以保留纤细的轮廓，较粗的网格则能提供更大范围的上下文信息。"),
            ("To compare the two views, keep the input image fixed. Trace the same edge on both grids and mark the points where the contour disappears.",
             "比较这两种视图时，保持输入图像不变。在两个网格上追踪同一条边缘，并标出轮廓消失的位置。"),
            ("An alternative is to sample the same map at several intervals. A larger interval increases the span of a filter without changing the number of sample points.",
             "另一种方法是在同一张特征图上使用不同的采样间隔。增大间隔可以扩大滤波器覆盖的范围，同时保持采样点数量不变。")]
        y=652
        for i in range(3):
            en,cn=sections[(i+page)%3]
            for t in textwrap.wrap(en,71):
                line(48,y,t);y-=20
            if dual:
                c.setStrokeColor("#3773cd");c.setLineWidth(1.5)
                c.line(49,y+10,49,y-34)
                for t in textwrap.wrap(cn,34):
                    line(60,y-3,t,"CN",13,"#28528b");y-=21
            y-=18
        for i,step in enumerate((1,2,3)):
            x=94+i*150
            for a in range(-3,4):
                for b in range(-3,4):
                    c.setFillColor("#3672c9" if a%step==0 and b%step==0 else "#d7e2f2")
                    c.circle(x+a*11,y-45+b*11,3,fill=1,stroke=0)
            line(x-25,y-102,"Interval "+str(step),"Helvetica",11)
        line(48,36,"Illustrative text for reader testing only","Times-Italic",11,"#64758c")
        c.showPage()
    c.save()
