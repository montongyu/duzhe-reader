using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using System.Reflection;
[assembly:AssemblyTitle("读者")]
[assembly:AssemblyProduct("读者")]
[assembly:AssemblyVersion("2.7.0.0")]
class Launcher {
 [STAThread]
 static void Main(){
  using(var gate=new System.Threading.Mutex(false,@"Local\DuzheReader-StartOrMaintain")){
   try{if(!gate.WaitOne(0)){MessageBox.Show("读者正在启动或维护文库，请稍后再试。","读者");return;}}
   catch(System.Threading.AbandonedMutexException){}
   try{Launch();}finally{gate.ReleaseMutex();}
  }
 }
 static void Launch(){
  try{
   var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DuzheReader");
   var profile=Path.Combine(root,"Profile");
   Directory.CreateDirectory(root);
   var selected=ReaderData.Current(root);
   var data=Path.Combine(selected,"Library");
   foreach(string folder in new[]{root,profile,data}){
    Directory.CreateDirectory(folder);
    if((File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)throw new IOException("拒绝使用重定向目录。");
   }
   var dir=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"runtime");
   var exe=Path.Combine(dir,"Duzhe.exe");
   foreach(var p in Process.GetProcessesByName("Duzhe")){
    try{if(p.MainModule.FileName.Equals(exe,StringComparison.OrdinalIgnoreCase)||p.MainWindowHandle!=IntPtr.Zero){
      if(p.MainWindowHandle!=IntPtr.Zero){if(IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle,9);SetForegroundWindow(p.MainWindowHandle);}
      return;
    }}catch(System.ComponentModel.Win32Exception){}
   }
   if(File.Exists(Path.Combine(root,"daily.on"))){
    try{LibraryTool.Daily(selected);}
    catch(Exception e){MessageBox.Show("自动备份未成功，仍将打开读者。"+e.Message,"读者");}
   }
   var start=new ProcessStartInfo(exe,"-purgecaches -no-remote -profile \""+profile+"\" -datadir \""+data+"\"");
   start.EnvironmentVariables["DUZHE_DATA_ROOT"]=selected;
   start.UseShellExecute=false;
   start.WorkingDirectory=dir;
   start.EnvironmentVariables["MOZ_NO_REMOTE"]="1";
   start.EnvironmentVariables["MOZ_CRASHREPORTER_DISABLE"]="1";
   using(var child=Process.Start(start)){
    if(child==null)throw new IOException("启动失败，请检查安装文件。");
    try{child.WaitForInputIdle(5000);}catch(InvalidOperationException){}
   }
  }catch(Exception e){MessageBox.Show(e.Message,"读者");}
 }
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int cmd);
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
}

