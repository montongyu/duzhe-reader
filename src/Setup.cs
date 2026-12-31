using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Windows.Forms;
using System.Reflection;
using Microsoft.Win32;
using System.Collections.Generic;
[assembly:AssemblyTitle("读者 安装与维护")]
[assembly:AssemblyVersion("1.0.2.0")]
class Setup {
 const string marker="DuzheReader-local-1";
 const string reg=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\DuzheReader";
 static string target=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","DuzheReader");
 static string menu=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"读者");
 static string desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
 static string exe="读者.exe",tool="文库管理.exe",un="卸载读者.exe";
 static bool trial;
 static void Guard(string folder){
  if((Directory.Exists(folder)||File.Exists(folder))&&(File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)throw new IOException("不支持重定向安装目录。");
 }
 static void Shortcut(string name,string folder,string file,bool remove){
  Guard(folder);string p=Path.Combine(folder,name+".lnk");Guard(p);
  if(!remove)Directory.CreateDirectory(folder);
  if(remove&&!File.Exists(p))return;
  dynamic host=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  dynamic sc=host.CreateShortcut(p);
  string dest=Path.Combine(target,file);
  if(File.Exists(p)&&!dest.Equals((string)sc.TargetPath,StringComparison.OrdinalIgnoreCase)){
   if(folder==desktop&&name=="读者")Shortcut("读者（安装版）",folder,file,remove);
   return;
  }
  if(remove){if(File.Exists(p))File.Delete(p);return;}
  Directory.CreateDirectory(folder);
  sc.TargetPath=dest;sc.WorkingDirectory=target;sc.IconLocation=dest+",0";sc.Save();
 }
 static void Links(bool remove){
  Shortcut("读者",desktop,exe,remove);Shortcut("读者",menu,exe,remove);
  Shortcut("文库管理",menu,tool,remove);Shortcut("卸载读者",menu,un,remove);
 }
 static void Install(){
  Guard(Path.GetDirectoryName(target));Guard(target);
  Guard(Path.Combine(target,marker));
  if(Directory.Exists(target)&&!File.Exists(Path.Combine(target,marker)))throw new IOException("此目录已被其他文件使用。");
  string stage=target+".new-"+Guid.NewGuid().ToString("N");
  Directory.CreateDirectory(stage);
  var list=new List<string>();
  using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
  using(var zip=new ZipArchive(s,ZipArchiveMode.Read)){
   foreach(var e in zip.Entries){
    var f=Path.GetFullPath(Path.Combine(stage,e.FullName));
    if(!f.StartsWith(stage+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("路径无效。");
    Directory.CreateDirectory(Path.GetDirectoryName(f));
    e.ExtractToFile(f,false);list.Add(e.FullName);
   }
  }
  foreach(string f in new[]{exe,tool,un,@"runtime\Duzhe.exe",@"runtime\app\omni.ja"})
   if(!File.Exists(Path.Combine(stage,f)))throw new IOException("安装文件不完整。");
  File.WriteAllLines(Path.Combine(stage,marker),list);
  string old=target+".previous-"+Guid.NewGuid().ToString("N");
  if(Directory.Exists(target))Directory.Move(target,old);
  try{Directory.Move(stage,target);}
  catch{if(Directory.Exists(old)&&!Directory.Exists(target))Directory.Move(old,target);throw;}
  Links(false);
  if(!trial)using(var key=Registry.CurrentUser.CreateSubKey(reg)){
   key.SetValue("DisplayName","读者");key.SetValue("DisplayVersion","1.0.2");key.SetValue("InstallLocation",target);
   key.SetValue("DisplayIcon",Path.Combine(target,exe));key.SetValue("UninstallString","\""+Path.Combine(target,un)+"\"");
  }
 }
 static void Remove(){
  Guard(Path.GetDirectoryName(target));Guard(target);string inventory=Path.Combine(target,marker);Guard(inventory);
  if(!File.Exists(inventory))throw new IOException("找不到安装清单。");
  var dirs=new HashSet<string>();
  var files=new List<string>();
  var entries=File.ReadAllLines(inventory);
  if(!entries.Contains(exe)||!entries.Contains(un)||!entries.Contains("runtime/app/omni.ja"))throw new IOException("安装清单不完整。");
  foreach(var entry in entries){
   if(entry.Split('/').Any(c=>c.Length==0||c=="."||c==".."||c.EndsWith(".")||c.EndsWith(" ")||c.IndexOfAny(Path.GetInvalidFileNameChars())>=0))throw new IOException("安装清单无效。");
   var f=Path.GetFullPath(Path.Combine(target,entry));
   if(!f.StartsWith(target+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("安装清单无效。");
   for(var d=Path.GetDirectoryName(f);!string.Equals(d,target,StringComparison.OrdinalIgnoreCase);d=Path.GetDirectoryName(d)){Guard(d);dirs.Add(d);}
   Guard(f);files.Add(f);
  }
  foreach(string f in files)if(!string.Equals(f,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase)&&File.Exists(f))File.Delete(f);
  Links(true);File.Delete(inventory);
  foreach(var d in dirs.OrderByDescending(s=>s.Length))if(Directory.Exists(d)&&!Directory.EnumerateFileSystemEntries(d).Any())Directory.Delete(d);
  if(!trial)Registry.CurrentUser.DeleteSubKeyTree(reg,false);
  if(!Directory.EnumerateFileSystemEntries(target).Any())Directory.Delete(target);
 }
 [STAThread]static int Main(string[] args){
  Application.EnableVisualStyles();
  trial=args.Length==2&&args[0]=="--test";
  try{
   if(trial){
    string root=Path.GetFullPath(args[1]);
    if(!root.EndsWith(@"\work\setup-test")||!File.Exists(Path.Combine(root,"fixture")))return 3;
    Guard(root);
    desktop=Path.Combine(root,"desktop");menu=Path.Combine(root,"menu");target=Path.Combine(root,"install");
   }
   bool installer=Assembly.GetExecutingAssembly().GetManifestResourceNames().Contains("payload");
   bool remove=!installer&&Path.GetFileName(Application.ExecutablePath)==un;
   Guid tempID;
   bool cleanup=!trial&&!installer&&args.Length==1&&args[0]=="--cleanup"&&
    Path.GetDirectoryName(Application.ExecutablePath).Equals(Path.GetTempPath().TrimEnd('\\'),StringComparison.OrdinalIgnoreCase)&&
    Guid.TryParseExact(Path.GetFileNameWithoutExtension(Application.ExecutablePath),"N",out tempID);
   if(!trial&&!cleanup&&args.Length!=0)return 3;
   if(!installer&&!remove&&!cleanup)return 3;
   if(!trial&&Process.GetProcessesByName("Duzhe").Any())throw new IOException("请先退出读者再继续。");
   if(remove&&!trial){
    if(!Path.Combine(target,un).Equals(Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))throw new IOException("请从已安装的读者目录运行卸载程序。");
    var copy=Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString("N")+".exe");
    File.Copy(Application.ExecutablePath,copy);Process.Start(copy,"--cleanup");return 0;
   }
   if(remove||cleanup){
    if(!trial&&MessageBox.Show("卸载读者？所有文献、附件、笔记和配置都会保留。","卸载读者",MessageBoxButtons.OKCancel,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.OK)return 0;
    Remove();if(!trial)MessageBox.Show("已卸载读者，文库已保留。","读者");return 0;
   }
   if(!trial&&MessageBox.Show("为当前用户安装读者 1.0.2 并创建快捷方式？\r\n\r\n"+target+"\r\n\r\n将沿用读者的本地文库。","安装读者",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return 0;
   Install();if(!trial&&MessageBox.Show("安装完成，立即打开读者？","读者",MessageBoxButtons.YesNo)==DialogResult.Yes)Process.Start(Path.Combine(target,exe));
   return 0;
  }catch(Exception e){if(trial)File.WriteAllText(Path.Combine(args[1],"error.txt"),e.ToString());else MessageBox.Show(e.Message,"读者",MessageBoxButtons.OK,MessageBoxIcon.Warning);return 1;}
 }
}
