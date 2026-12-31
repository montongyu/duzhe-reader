from ctypes import windll,byref,wintypes
import sys
from PIL import Image
u,g=windll.user32,windll.gdi32
u.SetProcessDPIAware()
hw=int(sys.argv[1])
r=wintypes.RECT()
u.GetWindowRect(hw,byref(r))
w,h=r.right-r.left,r.bottom-r.top
dc=u.GetWindowDC(hw); temp=g.CreateCompatibleDC(dc); bm=g.CreateCompatibleBitmap(dc,w,h)
old=g.SelectObject(temp,bm)
assert u.PrintWindow(hw,temp,2)
buf=__import__('ctypes').create_string_buffer(w*h*4)
g.GetBitmapBits(bm,len(buf),buf)
im=Image.frombuffer('RGB',(w,h),buf.raw,'raw','BGRX',0,1)
im.thumbnail((1180,790))
im.save("work/window.png")
g.SelectObject(temp,old);g.DeleteObject(bm);g.DeleteDC(temp);u.ReleaseDC(hw,dc)
