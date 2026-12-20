using System;
using System.IO;
using System.Collections.Generic;
using System.IO.Compression;
using System.Linq;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;
using System.Security.Cryptography;

[assembly: AssemblyTitle("Doubao Wallpaper")]
[assembly: AssemblyVersion("0.2.0.0")]

static class Wallpaper {
    const string Title = "豆包壁纸 · 0.2.0";
    static string Folder(Environment.SpecialFolder key) { return Environment.GetFolderPath(key); }
    static string local = Folder(Environment.SpecialFolder.LocalApplicationData);
    static string home = Path.Combine(local, "DoubaoWallpaper");
    static string app = Path.Combine(local, "Doubao", "Application", "Doubao.exe");
    static string[] roots = {Folder(Environment.SpecialFolder.DesktopDirectory), Folder(Environment.SpecialFolder.Programs)};
    static string bin { get { return Path.Combine(home, "app-0.2.0"); } }
    static string launcher { get { return Path.Combine(bin, "Wallpaper.exe"); } }
    static string Link(int i) {
        string path=Path.Combine(roots[i],"豆包.lnk");
        string route=Path.Combine(Path.GetDirectoryName(home),"DoubaoBootWinter");
        string saved=Path.Combine(route,"entry-"+i+".lnk");
        if(File.Exists(path)&&File.Exists(saved)){
            dynamic link=Shortcut(path);
            if(Same(link.TargetPath,Path.Combine(route,"DoubaoBoot.exe"))&&link.Arguments=="--open "+i)
                return saved;
        }
        return path;
    }
    static string Backup(int i) { return Path.Combine(home, "original-" + i + ".lnk"); }
    static void Info(string text) { MessageBox.Show(text, Title, MessageBoxButtons.OK, MessageBoxIcon.Information); }
    static bool Ask(string text) {
        return MessageBox.Show(text, Title, MessageBoxButtons.YesNo, MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button2) == DialogResult.Yes;
    }
    static bool Same(string a,string b) { return String.Equals(a,b,StringComparison.OrdinalIgnoreCase); }
    static dynamic Shortcut(string path) {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        return shell.CreateShortcut(path);
    }
    static bool PointsTo(string path, string target) {
        if (!File.Exists(path)) return false;
        dynamic link = Shortcut(path);
        return Same(link.TargetPath,target) && String.IsNullOrWhiteSpace(link.Arguments);
    }
    static void ReplaceLink(int i, bool restore) {
        string path=Link(i), saved=Backup(i);
        string temp=Path.Combine(Path.GetDirectoryName(path), Guid.NewGuid().ToString("N")+".lnk");
        try {
            if (restore) {
                if (!File.Exists(saved) || !PointsTo(path,launcher)) return;
                File.Copy(saved,temp);
                File.Replace(temp,path,null);
                File.Delete(saved);
            } else {
                if (!PointsTo(path,app)) throw new IOException("快捷方式已变化，请重试。");
                dynamic link=Shortcut(temp);
                link.TargetPath=launcher;
                link.WorkingDirectory=bin;
                link.IconLocation=app+",0";
                link.Description="豆包 · 已启用 Doubao Wallpaper";
                link.Save();
                if(!PointsTo(temp,launcher)) throw new IOException("快捷方式校验失败。");
                if(File.Exists(saved)) {
                    if(!File.ReadAllBytes(saved).SequenceEqual(File.ReadAllBytes(path)))
                        throw new IOException("已有不同版本的快捷方式备份，请先检查 "+home);
                } else File.Copy(path,saved);
                File.Replace(temp,path,null);
            }
        } finally { if(File.Exists(temp)) File.Delete(temp); }
    }
    static void Install(int[] ids) {
        Directory.CreateDirectory(home);
        string stage=Path.Combine(home, "stage-"+Guid.NewGuid().ToString("N"));
        var required=new[]{"Wallpaper.exe","node.exe","main.mjs","panel.js","library.mjs","LICENSE","NODE-LICENSE.txt"};
        var replaced=new Stack<string>();
        var done=new Stack<int>();
        bool clean=true;
        Directory.CreateDirectory(stage);
        try {
            using(Stream s=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            using(var zip=new ZipArchive(s,ZipArchiveMode.Read)) {
                foreach(var entry in zip.Entries) {
                    if(!required.Contains(entry.FullName))throw new InvalidDataException("安装包包含未知文件");
                    entry.ExtractToFile(Path.Combine(stage,entry.Name));
                }
            }
            if(required.Any(f=>!File.Exists(Path.Combine(stage,f))))throw new InvalidDataException("安装包缺少文件");
            Directory.CreateDirectory(bin);
            foreach(string name in required){
                string to=Path.Combine(bin,name),from=Path.Combine(stage,name);
                if(File.Exists(to)) File.Replace(from,to,from+".previous");
                else File.Move(from,to);
                replaced.Push(name);
            }
            foreach(int i in ids){ReplaceLink(i,false);done.Push(i);}
        }catch{
            clean=false;
            try{
                foreach(int i in done)ReplaceLink(i,true);
                foreach(string name in replaced){
                    string backup=Path.Combine(stage,name+".previous"),to=Path.Combine(bin,name);
                    if(File.Exists(backup))File.Replace(backup,to,null);
                    else File.Delete(to);
                }
                clean=true;
            }catch(Exception error){
                throw new IOException("还原未完成，请保留备份目录 "+stage,error);
            }
            throw;
        }finally{if(clean&&Directory.Exists(stage))Directory.Delete(stage,true);}
    }
    static void Setup() {
        int[] active={0,1};
        active=active.Where(i=>PointsTo(Link(i),launcher)).ToArray();
        if(active.Length>0) {
            if(Ask("已启用主题。要还原原来的豆包快捷方式吗？\n\n请先从托盘退出豆包。保留壁纸设置和程序文件。")) {
                foreach(int i in active) {
                    if(!File.Exists(Backup(i))) throw new IOException("缺少原始快捷方式备份，已停止还原。");
                }
                foreach(int i in active) ReplaceLink(i,true);
                Info("已恢复原来的快捷方式。退出豆包后，可删除程序目录。\n"+bin);
            }
            return;
        }
        if(!File.Exists(app)) throw new IOException("未找到默认安装位置的豆包桌面版。");
        int[] ids=new[]{0,1}.Where(i=>PointsTo(Link(i),app)).ToArray();
        if(ids.Length==0) throw new IOException("未找到当前用户的标准「豆包」快捷方式。请使用源码版启动器，或先恢复默认桌面快捷方式。");
        string names=String.Join("、",ids.Select(i=>i==0?"桌面":"开始菜单"));
        if(!Ask("为"+names+"里的「豆包」启用壁纸吗？\n\n会备份并更改上述快捷方式，安装到当前用户目录，内含 Node.js。不会修改豆包程序或开机启动项。\n\n主题模式会开启本机调试端口，其他本机程序可能控制该窗口。仅在可信电脑使用。完全退出豆包即可关闭端口。\n\n再次运行此安装包可还原。")) return;
        Install(ids);
        Info("设置完成。请从托盘完全退出豆包，再点击"+names+"里的「豆包」。\n旧任务栏图标和开机自启仍会走普通模式。");
    }
    static void Launch() {
        if(!File.Exists(app)) throw new IOException("找不到豆包客户端。");
        bool first;
        using(var session=new Mutex(true,@"Local\DoubaoWallpaper-Session",out first)) {
            if(!first) { Process.Start(app); return; }
            if(Process.GetProcessesByName("Doubao").Length>0) {
                if(Ask("豆包已经运行。本次要直接打开现有窗口吗？\n\n若没有壁纸，请先从系统托盘完全退出豆包，再点这个图标。")) Process.Start(app);
                return;
            }
            var start=new ProcessStartInfo(Path.Combine(bin,"node.exe"),"main.mjs --shortcut");
            start.WorkingDirectory=bin;
            start.UseShellExecute=false;
            start.CreateNoWindow=true;
            start.EnvironmentVariables.Remove("NODE_OPTIONS");
            start.EnvironmentVariables.Remove("NODE_PATH");
            using(var proc=Process.Start(start)) {
                proc.WaitForExit();
                if(proc.ExitCode!=0 && Ask("主题未能加载。可在下列位置查看日志。\n"+Path.Combine(bin,"launcher.log")+"\n\n要打开普通豆包吗？若豆包已在运行，请先从托盘退出以关闭调试端口。")) Process.Start(app);
            }
        }
    }
    static void Verify() {
        // Exercise the real installer against disposable shortcuts only.
        string dir=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),"WallpaperTest-"+Guid.NewGuid().ToString("N"))).FullName;
        try {
            home=Path.Combine(dir,"模拟用户");
            roots=new[]{Path.Combine(dir,"桌面"),Path.Combine(dir,"开始菜单")};
            app=Path.Combine(Environment.SystemDirectory,"notepad.exe");
            foreach(string r in roots) Directory.CreateDirectory(r);
            foreach(int i in new[]{0,1}){
                dynamic l=Shortcut(Link(i)); l.TargetPath=app; l.Save();
            }
            var originals=roots.Select((r,i)=>File.ReadAllBytes(Link(i))).ToArray();
            Install(new[]{0,1});
            foreach(int i in new[]{0,1}) {
                if(!PointsTo(Link(i),launcher)) throw new Exception("Install verification failed");
                ReplaceLink(i,true);
                if(!originals[i].SequenceEqual(File.ReadAllBytes(Link(i)))) throw new Exception("Restore verification failed");
            }
            string panel=Path.Combine(bin,"panel.js");
            File.WriteAllText(panel,"old version");
            File.WriteAllText(Path.Combine(bin,"user.txt"),"keep");
            File.WriteAllText(Backup(1),"conflict");
            bool failed=false;
            try{Install(new[]{0,1});}catch(IOException){failed=true;}
            if(!failed||!originals[0].SequenceEqual(File.ReadAllBytes(Link(0)))||File.ReadAllText(panel)!="old version")
                throw new IOException("Failed install did not roll back");
            File.Delete(Backup(1));
            string route=Directory.CreateDirectory(Path.Combine(dir,"DoubaoBootWinter")).FullName;
            string entry=Link(0),saved=Path.Combine(route,"entry-0.lnk");
            File.Copy(entry,saved);
            dynamic outer=Shortcut(entry);
            outer.TargetPath=Path.Combine(route,"DoubaoBoot.exe");outer.Arguments="--open 0";outer.Save();
            if(Link(0)!=saved)throw new IOException("Nested shortcut not found");
            Install(new[]{0});
            if(File.ReadAllText(panel)=="old version"||File.ReadAllText(Path.Combine(bin,"user.txt"))!="keep")
                throw new IOException("Reinstall did not refresh the application safely");
            if(!PointsTo(saved,launcher))throw new IOException("Nested shortcut update failed");
            ReplaceLink(0,true);
            if(!originals[0].SequenceEqual(File.ReadAllBytes(saved)))throw new IOException("Nested shortcut restore failed");
            var p=new ProcessStartInfo(Path.Combine(bin,"node.exe"),"--check main.mjs");
            p.UseShellExecute=false; p.CreateNoWindow=true; p.WorkingDirectory=bin;
            using(var check=Process.Start(p)){ check.WaitForExit(); if(check.ExitCode!=0) throw new Exception("Runtime verification failed"); }
        } finally { Directory.Delete(dir,true); }
    }
    [STAThread] static int Main(string[] args) {
        bool verify=args.Length==1 && args[0]=="--verify-package";
        try {
#if INSTALLER
            if(verify) Verify();
            else {
                bool first;
                using(var gate=new Mutex(true,@"Local\DoubaoWallpaper-Setup",out first)) {
                    if(first) Setup();
                }
            }
#else
            Launch();
#endif
            return 0;
        } catch(Exception e) {
            if(verify) Console.Error.WriteLine(e.ToString());
            else MessageBox.Show(e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
