"""Create two original reading samples in a dedicated integration-test folder."""
import os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import textwrap

root=Path(os.environ["LOCALAPPDATA"])/"DuzheReaderTest06"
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

# Independent, synthetic source snapshot. No access to an existing user library.
import sqlite3,shutil
source=root/'SampleImport'
files=source/'storage'/'TESTPDF1'
files.mkdir(parents=True,exist_ok=True)
assert source.resolve()==source and files.resolve()==files
shutil.copyfile(root/'paper.pdf',files/'paper.pdf')
db=sqlite3.connect(':memory:')
db.executescript("""
create table libraries(libraryID,type);insert into libraries values(1,'user');
create table items(itemID,key,itemTypeID,libraryID);
insert into items values(1,'TESTITEM',1,1),(2,'TESTPDF1',2,1),(3,'TESTNOTE',3,1),(4,'TESTANNO',4,1);
create table itemTypesCombined(itemTypeID,typeName);
insert into itemTypesCombined values(1,'journalArticle'),(2,'attachment'),(3,'note'),(4,'annotation');
create table deletedItems(itemID);
create table fieldsCombined(fieldID,fieldName);insert into fieldsCombined values(1,'title');
create table itemData(itemID,fieldID,valueID);insert into itemData values(1,1,1);
create table itemDataValues(valueID,value);insert into itemDataValues values(1,'Imported fixture');
create table creators(creatorID,firstName,lastName,fieldMode);insert into creators values(1,'Alice','Example',0);
create table creatorTypes(creatorTypeID,creatorType);insert into creatorTypes values(1,'author');
create table itemCreators(itemID,creatorID,creatorTypeID,orderIndex);insert into itemCreators values(1,1,1,0);
create table itemTags(itemID,tagID);insert into itemTags values(1,1);
create table tags(tagID,name);insert into tags values(1,'paper-test');
create table collections(collectionID,collectionName,parentCollectionID,libraryID);insert into collections values(1,'Sample',null,1);
create table collectionItems(collectionID,itemID);insert into collectionItems values(1,1);
create table itemAttachments(itemID,parentItemID,path,contentType);insert into itemAttachments values(2,1,'storage:paper.pdf','application/pdf');
create table itemNotes(itemID,parentItemID,note);insert into itemNotes values(3,1,'<p>fixture</p>');
create table itemAnnotations(itemID,parentItemID,type,text,comment,color,pageLabel,sortIndex,position);
insert into itemAnnotations values(4,2,1,'abc','note','#ffd400','1','00000|000010|00060','{"pageIndex":0,"rects":[[48,649,131,665]]}');
""")
(source/'zotero.sqlite').write_bytes(db.serialize())
db.close()
