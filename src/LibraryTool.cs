using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Windows.Forms;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Reflection;
[assembly:AssemblyTitle("读者文库管理")]
[assembly:AssemblyVersion("1.3.0.0")]
class LibraryTool{
 static string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DuzheReader");
 static string library=Path.Combine(root,"Library");
 const string mark="Duzhe-Local-Backup-v1";
 static void CheckDir(string dir){
  if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new IOException("文库中存在重定向路径，操作已停止。");
 }
 static void Available(){
  if(Process.GetProcessesByName("Duzhe").Any())throw new IOException("请先完全退出读者，再管理文库。");
 }
 static IEnumerable<string> Files(string dir){
  CheckDir(dir);
  foreach(string f in Directory.GetFiles(dir)){
   CheckDir(f);
   if(!f.EndsWith("-shm")&&!f.EndsWith(".tmp"))yield return f;
  }
  foreach(string sub in Directory.GetDirectories(dir))foreach(string f in Files(sub))yield return f;
 }
 static void Database(string dir){
  byte[] header=new byte[16];
  using(var f=File.Open(Path.Combine(dir,"zotero.sqlite"),FileMode.Open,FileAccess.Read,FileShare.None)){
   if(f.Read(header,0,16)!=16||Encoding.ASCII.GetString(header)!="SQLite format 3\0")throw new IOException("无法识别文库。");
  }
 }
 static string Hash(string p){
  using(var h=SHA256.Create())using(var f=File.OpenRead(p))return BitConverter.ToString(h.ComputeHash(f)).Replace("-","");
 }
 static void Backup(string file){
  Available();CheckDir(root);CheckDir(library);Database(library);
  if(file.StartsWith(library+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("请选择文库以外的位置。");
  var part=file+"."+Guid.NewGuid().ToString("N")+".partial";
  try{
   using(var zip=ZipFile.Open(part,ZipArchiveMode.Create)){
    var index=new List<string>();
    foreach(string f in Files(library)){
     var name=f.Substring(library.Length+1).Replace('\\','/');
     zip.CreateEntryFromFile(f,"Library/"+name,CompressionLevel.Fastest);
     index.Add(Hash(f)+" "+name);
    }
    using(var sw=new StreamWriter(zip.CreateEntry(mark).Open()))foreach(var s in index)sw.WriteLine(s);
   }
   Available();File.Move(part,file);
  }finally{if(File.Exists(part))File.Delete(part);}
 }
 static void Restore(string file){
  Available();Directory.CreateDirectory(root);CheckDir(root);
  var incoming=Path.Combine(root,"Import-"+Guid.NewGuid().ToString("N"));
  using(var z=ZipFile.OpenRead(file)){
   var meta=z.GetEntry(mark);
   if(meta==null)throw new IOException("只接受读者文库管理工具生成的备份。");
   Directory.CreateDirectory(incoming);
   using(var sr=new StreamReader(meta.Open())){
    for(string line;(line=sr.ReadLine())!=null;){
     string rel=line.Substring(65);var parts=rel.Split('/');
     if(parts.Any(p=>p=="."||p==".."||p.Length==0||p.EndsWith(".")||p.EndsWith(" ")||p.IndexOfAny(Path.GetInvalidFileNameChars())>=0))throw new IOException("文件路径无效。");
     string dest=Path.GetFullPath(Path.Combine(incoming,rel));
     if(!dest.StartsWith(incoming+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("无效路径。");
     Directory.CreateDirectory(Path.GetDirectoryName(dest));
     var entry=z.GetEntry("Library/"+rel);if(entry==null)throw new IOException("文件缺失。");
     entry.ExtractToFile(dest,false);
     if(Hash(dest)!=line.Substring(0,64))throw new IOException("备份校验失败。");
    }
   }
  }
  Database(incoming);Available();
  string prev=Path.Combine(root,"Library-before-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff"));
  if(Directory.Exists(library)){CheckDir(library);Directory.Move(library,prev);}
  try{Directory.Move(incoming,library);}catch{if(Directory.Exists(prev)&&!Directory.Exists(library))Directory.Move(prev,library);throw;}
 }
 static string Pick(bool save){
  using(FileDialog dlg=save?(FileDialog)new SaveFileDialog():new OpenFileDialog()){
   dlg.Filter="读者文库备份 (*.zip)|*.zip";
   if(save)dlg.FileName="读者文库-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".zip";
   return dlg.ShowDialog()==DialogResult.OK?dlg.FileName:null;
  }
 }
 [STAThread]static int Main(string[] args){
  using(var gate=new System.Threading.Mutex(false,@"Local\DuzheReader-StartOrMaintain")){
   try{if(!gate.WaitOne(0)){if(args.Length==0)MessageBox.Show("另一个读者操作正在进行，请稍后再试。","文库管理");return 3;}}
   catch(System.Threading.AbandonedMutexException){}
   try{return Run(args);}finally{gate.ReleaseMutex();}
  }
 }
 static int Run(string[] args){
  try{
   if(args.Length==2&&args[0]=="--selftest"){
    root=Path.GetFullPath(args[1]);if(!root.EndsWith(@"\work\backup-test")||!File.Exists(Path.Combine(root,"fixture")))return 2;
    library=Path.Combine(root,"Library");string file=Path.Combine(root,Guid.NewGuid()+".zip");Backup(file);Restore(file);return 0;
   }
   Application.EnableVisualStyles();Available();
   var ans=MessageBox.Show("是　备份文献、已存储附件、笔记和画布\r\n否　从读者备份恢复文库\r\n\r\n链接到外部的文件需另行备份。恢复前会自动保留当前文库。","读者 · 文库管理",MessageBoxButtons.YesNoCancel,MessageBoxIcon.Information);
   if(ans==DialogResult.Cancel)return 0;
   var fileName=Pick(ans==DialogResult.Yes);if(fileName==null)return 0;
   if(ans==DialogResult.Yes)Backup(fileName);
   else if(MessageBox.Show("将此备份作为当前文库？请仅恢复来自自己设备的可信备份。","恢复文库",MessageBoxButtons.OKCancel,MessageBoxIcon.Warning)!=DialogResult.OK)return 0;
   else Restore(fileName);
   MessageBox.Show("操作已完成。","读者 · 文库管理");
   return 0;
  }catch(Exception e){if(args.Length==0)MessageBox.Show(e.Message,"文库管理",MessageBoxButtons.OK,MessageBoxIcon.Warning);return 1;}
 }
}
