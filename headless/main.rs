use std::{process::ExitCode,sync::{Arc,atomic::{AtomicBool,Ordering}},thread,time::Duration};
fn main() -> Result<ExitCode,Box<dyn std::error::Error>> {
    let mut args:Vec<String>=std::env::args().skip(1).collect();
    if args.is_empty(){args.push("--local".into());}
    if args[0]=="--help"{
        println!("desk-server [--local | --lan | --online | --dedicated | --setup HOST | --link]\nData: {}",campaign_desk::home()?.display());
        return Ok(ExitCode::SUCCESS)
    }
    if !matches!(args[0].as_str(),"--local"|"--lan"|"--online"|"--dedicated"|"--setup"|"--link"){
        return Err("Unknown mode. Try --help".into())
    }
    let stopped=Arc::new(AtomicBool::new(false));
    let signal=stopped.clone();
    ctrlc::set_handler(move || signal.store(true,Ordering::SeqCst))?;
    let mut engine=campaign_desk::Runtime::start(&args,false)?;
    while !stopped.load(Ordering::SeqCst){
        if let Some(status)=engine.child.try_wait()?{
            return Ok(if status.success(){ExitCode::SUCCESS}else{ExitCode::FAILURE})
        }
        thread::sleep(Duration::from_millis(100));
    }
    Ok(ExitCode::SUCCESS)
}
