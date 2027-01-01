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
#if !LAUNCHER
[assembly:AssemblyTitle("读者文库管理")]
[assembly:AssemblyVersion("3.4.0.0")]
#endif
class LibraryTool{
 static string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DuzheReader");
 static string library=Path.Combine(root,"Library");
 const string mark="Duzhe-Local-Backup-v1";
 static void CheckDir(string dir){
  if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new IOException("文库中存在重定向路径，操作已停止。");
 }
 static bool test;
 static void Available(){
  if(test)return;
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
 static string BackupFolder(string selected){
  var config=Path.Combine(selected,"backup-dir.txt");
  if(!File.Exists(config))return Path.Combine(selected,"Daily");
  CheckDir(config);var folder=Path.GetFullPath(File.ReadAllText(config));
  ReaderData.Verify(folder);
  if(!Path.GetFileName(folder).StartsWith("DuzheBackups-")||!File.Exists(Path.Combine(folder,".reader-backups"))||
     (folder+@"\").StartsWith(library+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("备份目录无效。");
  return folder;
 }
 static string Incremental(){
  Available();Database(library);
  var folder=BackupFolder(root);Directory.CreateDirectory(folder);ReaderData.Verify(folder);
  var blobs=Path.Combine(folder,"objects");Directory.CreateDirectory(blobs);CheckDir(blobs);
  var index=new List<string>{mark};
  foreach(string source in Files(library)){
   string hash=Hash(source),dest=Path.Combine(blobs,hash);
   if(!File.Exists(dest)){
    var temp=dest+"."+Guid.NewGuid().ToString("N");
    File.Copy(source,temp,false);
    if(Hash(temp)!=hash)throw new IOException("文件发生变化，请重试。");
    File.Move(temp,dest);
   }else{CheckDir(dest);if(Hash(dest)!=hash)throw new IOException("增量数据校验失败，请使用新备份目录。");}
   index.Add(hash+" "+source.Substring(library.Length+1).Replace('\\','/'));
  }
  var name=Path.Combine(folder,"Snapshot-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+"-"+Guid.NewGuid().ToString("N")+".dzsnap");
  File.WriteAllLines(name+".partial",index);File.Move(name+".partial",name);return name;
 }
 static void UnpackSnapshot(string file,string incoming){
  var blobs=Path.Combine(Path.GetDirectoryName(file),"objects");
  ReaderData.Verify(blobs);CheckDir(file);
  using(var sr=new StreamReader(file)){
   if(sr.ReadLine()!=mark)throw new IOException("增量备份标识无效。");
   for(string line;(line=sr.ReadLine())!=null;){
    if(!System.Text.RegularExpressions.Regex.IsMatch(line,@"^[A-F0-9]{64} .+"))throw new IOException("增量备份清单无效。");
    string hash=line.Substring(0,64),rel=line.Substring(65),source=Path.Combine(blobs,hash);
    CheckDir(source);var dest=Target(incoming,rel);
    File.Copy(source,dest,false);if(Hash(dest)!=hash)throw new IOException("快照校验失败。");
   }
  }
 }
 static string Target(string incoming,string rel){
  var parts=rel.Split('/');
  if(parts.Any(p=>p=="."||p==".."||p.Length==0||p.EndsWith(".")||p.EndsWith(" ")||p.IndexOfAny(Path.GetInvalidFileNameChars())>=0||
   System.Text.RegularExpressions.Regex.IsMatch(p,@"^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)",System.Text.RegularExpressions.RegexOptions.IgnoreCase)))throw new IOException("文件路径无效。");
  string dest=Path.GetFullPath(Path.Combine(incoming,rel));
  if(!dest.StartsWith(incoming+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("无效路径。");
  Directory.CreateDirectory(Path.GetDirectoryName(dest));return dest;
 }
 static void Restore(string file){
  Available();Directory.CreateDirectory(root);CheckDir(root);
  var incoming=Path.Combine(root,"Import-"+Guid.NewGuid().ToString("N"));
  if(file.EndsWith(".dzsnap",StringComparison.OrdinalIgnoreCase)){Directory.CreateDirectory(incoming);UnpackSnapshot(file,incoming);}
  else using(var z=ZipFile.OpenRead(file)){
   var meta=z.GetEntry(mark);
   if(meta==null)throw new IOException("只接受读者文库管理工具生成的备份。");
   Directory.CreateDirectory(incoming);
   using(var sr=new StreamReader(meta.Open())){
    for(string line;(line=sr.ReadLine())!=null;){
     string rel=line.Substring(65),dest=Target(incoming,rel);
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
 public static void Daily(string selected){
  root=selected;library=Path.Combine(root,"Library");
  var folder=BackupFolder(root);
  Directory.CreateDirectory(folder);CheckDir(folder);
  string name=Path.Combine(folder,"Reader-"+DateTime.Today.ToString("yyyyMMdd")+".zip");
  if(File.Exists(name))return;
  Backup(name);
  var generated=Directory.GetFiles(folder,"Reader-????????.zip").Where(f=>System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(f),@"^Reader-\d{8}\.zip$")).OrderByDescending(f=>f);
  foreach(var old in generated.Skip(7)){
   CheckDir(old);
   using(var zip=ZipFile.OpenRead(old)){if(zip.GetEntry(mark)==null)continue;}
   File.Delete(old);
  }
 }
 static void Relocate(string home,string destination){
  Available();ReaderData.Verify(destination);Database(library);
  if((destination+@"\").StartsWith(library+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("请在文库以外选择目录。");
  var next=Path.Combine(destination,"DuzheLibrary-"+Guid.NewGuid().ToString("N"));
  var target=Path.Combine(next,"Library");Directory.CreateDirectory(target);
  foreach(var source in Files(library)){
   var dest=Path.Combine(target,source.Substring(library.Length+1));
   Directory.CreateDirectory(Path.GetDirectoryName(dest));File.Copy(source,dest,false);
   if(Hash(source)!=Hash(dest))throw new IOException("文库复制校验失败。");
  }
  Database(target);Available();
  File.WriteAllText(Path.Combine(next,".reader-library"),mark);
  ReaderData.Select(home,next);
 }
 static DialogResult Choose(){
  using(var panel=new Form()){
   panel.Text="读者 · 文库管理";panel.StartPosition=FormStartPosition.CenterScreen;
   panel.FormBorderStyle=FormBorderStyle.FixedDialog;panel.MaximizeBox=false;panel.MinimizeBox=false;
   panel.AutoScaleMode=AutoScaleMode.Dpi;panel.AutoScaleDimensions=new System.Drawing.SizeF(96,96);
   panel.ClientSize=new System.Drawing.Size(400,332);panel.Font=System.Drawing.SystemFonts.MessageBoxFont;
   panel.Controls.Add(new Label{Text=library,AutoEllipsis=true,Left=18,Top=18,Width=364,Height=38});
   var flag=Path.Combine(ReaderData.Home,"daily.on");
   var labels=new[]{"备份整个文库…","从本地备份恢复…","复制文库到新目录并切换…",(File.Exists(flag)?"关闭":"启用")+"每日首次启动备份（保留 7 份）","选择每日和增量备份目录…","创建增量备份"};
   var results=new[]{DialogResult.Yes,DialogResult.No,DialogResult.Retry,DialogResult.Ignore,DialogResult.Abort,DialogResult.OK};
   for(int i=0;i<labels.Length;i++)panel.Controls.Add(new Button{Text=labels[i],Left=18,Top=60+39*i,Width=364,Height=34,DialogResult=results[i]});
   panel.Controls.Add(new Label{Text="备份不包含外部链接文件。恢复和切换都会保留原文库。",Left=18,Top=302,Width=364,Height=24});
   return panel.ShowDialog();
  }
 }
 static void Options(DialogResult result){
  var home=ReaderData.Home;
  var flag=Path.Combine(home,"daily.on");
  if(result==DialogResult.OK){
   MessageBox.Show("增量备份已保存。请保留旁边的 objects 文件夹。\n"+Incremental(),"读者");
  }else if(result==DialogResult.Abort){
   using(var dlg=new FolderBrowserDialog()){
    dlg.Description="选择独立备份目录的上级文件夹";
    if(dlg.ShowDialog()!=DialogResult.OK)return;
    ReaderData.Verify(dlg.SelectedPath);
    if((dlg.SelectedPath+@"\").StartsWith(library+@"\",StringComparison.OrdinalIgnoreCase))throw new IOException("请选择文库外的位置。");
    var target=Path.Combine(dlg.SelectedPath,"DuzheBackups-"+Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(target);File.WriteAllText(Path.Combine(target,".reader-backups"),mark);
    var config=Path.Combine(root,"backup-dir.txt");if(File.Exists(config))CheckDir(config);
    File.WriteAllText(config,target);
    MessageBox.Show("后续备份将保存到\n"+target,"读者");
   }
  }else if(result==DialogResult.Ignore){
   if(File.Exists(flag))File.Delete(flag);else File.WriteAllText(flag,"daily");
  }else if(result==DialogResult.Retry){
   using(var dlg=new FolderBrowserDialog()){
    dlg.Description="选择存放新文库的上级目录";
    if(dlg.ShowDialog()!=DialogResult.OK)return;
    Relocate(home,dlg.SelectedPath);
    MessageBox.Show("文库复制并校验完成。下次启动时使用新目录。","读者");
   }
  }
 }
 static string Pick(bool save){
  using(FileDialog dlg=save?(FileDialog)new SaveFileDialog():new OpenFileDialog()){
   dlg.Filter=save?"读者文库备份 (*.zip)|*.zip":"读者备份 (*.zip, *.dzsnap)|*.zip;*.dzsnap";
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
    test=true;ReaderData.Verify(root);library=Path.Combine(root,"Library");string file=Path.Combine(root,Guid.NewGuid()+".zip");Backup(file);Restore(file);Daily(root);
    var snap=Incremental();var objects=Path.Combine(BackupFolder(root),"objects");
    int count=Directory.GetFiles(objects).Length;
    Incremental();if(count!=Directory.GetFiles(objects).Length)return 5;Restore(snap);
    var bad=Path.Combine(root,"bad.dzsnap");File.WriteAllLines(bad,new[]{mark,Path.GetFileName(Directory.GetFiles(objects).First())+" ../outside.txt"});
    try{Restore(bad);return 6;}catch(IOException){}
    Database(library);
    string fixture=Path.Combine(root,Guid.NewGuid().ToString("N"));Directory.CreateDirectory(fixture);
    Relocate(fixture,fixture);Database(Path.Combine(ReaderData.Current(fixture),"Library"));return 0;
   }
   Application.EnableVisualStyles();Available();
   Directory.CreateDirectory(ReaderData.Home);
   root=ReaderData.Current(ReaderData.Home);library=Path.Combine(root,"Library");
   var ans=Choose();
   if(ans!=DialogResult.Yes&&ans!=DialogResult.No){Options(ans);return 0;}
   var fileName=Pick(ans==DialogResult.Yes);if(fileName==null)return 0;
   if(ans==DialogResult.Yes)Backup(fileName);
   else if(MessageBox.Show("将此备份作为当前文库？请仅恢复来自自己设备的可信备份。","恢复文库",MessageBoxButtons.OKCancel,MessageBoxIcon.Warning)!=DialogResult.OK)return 0;
   else Restore(fileName);
   MessageBox.Show("操作已完成。","读者 · 文库管理");
   return 0;
  }catch(Exception e){if(args.Length==0)MessageBox.Show(e.Message,"文库管理",MessageBoxButtons.OK,MessageBoxIcon.Warning);return 1;}
 }
}
