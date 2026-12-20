//! Both executables embed the exact same tested, dependency-complete JS distribution.
use std::{fs, io, path::PathBuf, process::{Child,Command,Stdio}, thread, time::Duration};
use flate2::read::GzDecoder;
use tempfile::TempDir;

pub fn home() -> io::Result<PathBuf> {
    let path=std::env::var_os("DESK_HOME").map(PathBuf::from)
        .or_else(||dirs::data_local_dir().map(|p|p.join("CampaignDesk")))
        .ok_or_else(||io::Error::other("Set DESK_HOME to a writable directory"))?;
    fs::create_dir_all(&path)?;
    path.canonicalize()
}

pub struct Runtime {
    pub child: Child,
    _files: TempDir,
}
impl Runtime {
    pub fn start(args: &[String], gui: bool) -> io::Result<Self> {
        let dir=tempfile::Builder::new().prefix("campaign-desk-").tempdir()?;
        let payload=include_bytes!("../engine.tar.gz");
        tar::Archive::new(GzDecoder::new(&payload[..])).unpack(dir.path())?;
        let exe=if cfg!(windows) {"runtime/node.exe"} else {"runtime/node"};
        let data=home()?;
        let mut cmd=Command::new(dir.path().join(exe));
        cmd.arg(dir.path().join("start.mjs")).args(args).current_dir(&data)
            .env("DESK_HOME",&data).env("DESK_MANAGED","1").env("DESK_NO_BROWSER","1")
            .env_remove("NODE_OPTIONS").env_remove("NODE_PATH").stdin(Stdio::piped());
        if gui {
            cmd.env("DESK_NATIVE","1").stdout(Stdio::piped());
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000);
            }
        }
        Ok(Self {child:cmd.spawn()?,_files:dir})
    }
}
impl Drop for Runtime {
    fn drop(&mut self) {
        // Closing the control pipe also stops the host when its parent exits unexpectedly.
        drop(self.child.stdin.take());
        for _ in 0..60 {
            if let Ok(Some(_))=self.child.try_wait(){return}
            thread::sleep(Duration::from_millis(50));
        }
        let _=self.child.kill();
        let _=self.child.wait();
    }
}
