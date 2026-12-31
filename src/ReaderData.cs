using System;
using System.IO;
using System.Text;
using System.Linq;
static class ReaderData {
 public static string Home { get {return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DuzheReader");} }
 public static void Verify(string p){
  for(var d=new DirectoryInfo(p);d!=null;d=d.Parent){
   if(!d.Exists)throw new IOException("文库目录不存在，请检查磁盘连接。");
   if((d.Attributes&FileAttributes.ReparsePoint)!=0||d.Name.Equals("Zotero",StringComparison.OrdinalIgnoreCase))
    throw new IOException("请使用独立的读者目录，不可使用 Zotero 或重定向目录。");
  }
 }
 public static string Current(string home){
  Verify(home);
  var file=Path.Combine(home,"library-root.txt");
  if(!File.Exists(file))return home;
  var path=Path.GetFullPath(File.ReadAllText(file));
  Verify(path);
  if(!Path.GetFileName(path).StartsWith("DuzheLibrary-")||
     !File.Exists(Path.Combine(path,".reader-library"))||
     !File.Exists(Path.Combine(path,"Library","zotero.sqlite")))throw new IOException("没有找到独立文库，请检查路径。");
  return path;
 }
 public static void Select(string home,string path){
  var file=Path.Combine(home,"library-root.txt");
  var temp=file+"."+Guid.NewGuid().ToString("N");
  File.WriteAllText(temp,path,Encoding.UTF8);
  if(File.Exists(file))File.Replace(temp,file,file+".previous");else File.Move(temp,file);
 }
}